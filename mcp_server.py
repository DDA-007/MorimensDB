"""Read-only Morimens MCP over stdio. Reads the local SQLite snapshot only."""
from contextlib import closing
import json
import sqlite3
import sys

import query
from lookup_index import MODES, SECTIONS

VERSIONS = ("2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05")


def schema(props, required=()):
    return {"type": "object", "properties": props, "required": list(required), "additionalProperties": False}


def tool(name, description, args):
    return {"name": name, "description": description, "inputSchema": args, "annotations": {
        "readOnlyHint": True, "destructiveHint": False, "idempotentHint": True, "openWorldHint": False
    }}


def number(low, high):
    return {"type": "integer", "minimum": low, "maximum": high}


S = {"type": "string", "minLength": 1, "maxLength": 200}
CAP = dict(number(10, 60), enum=list(query.STEPS))
TOOLS = [
    tool("morimens_catalog", "查看本地快照日期、来源、限制、条目数量和地图覆盖情况。", schema({})),
    tool("morimens_search", "搜索中英文名、拼音、别名、卡名、技能效果、关卡节点或怪物。空格分词。"
         "book 汇总资料库七类档案，pvp 汇总相位对弈四类档案。单独检索可用 character、wheel、wheel_card（命轮衍生牌）、skill、stage、relic、posse、covenant、covenant_piece、orison、enemy、enemy_form、enemy_skill、story、resonance、event、glossary、card、mode、pvp_kit、pvp_card、pvp_wheel、pvp_posse、pvp_state。"
         "pve_card 合并检索角色技能与命轮衍生牌。category 可选关卡分类（如主线、融灾）、造物套装名（如凋亡、处决）或技能分组（如 cards、talents）。返回摘要和 ID。", schema({
             "query": S, "type": S, "realm": S, "cost": {**S, "description":"费用字符串，如 0、2、X。对弈卡牌可配合 category 筛选技能或命轮。"},
             "mode": {"type": "string", "enum": list(MODES)},
             "chapter": S, "chapter_number": number(0, 99),
             "difficulty": {**S, "description":"难度或危险等级，如 困难、SSS、癫狂、12，数字请传字符串。"},
             "stage_number":number(1, 999), "period":number(1, 999), "wave":number(1, 5),
             "style":number(1, 99), "floor":number(1, 99), "variant":number(1, 99),
             "zone":{**S, "description":"无光之境界域路线，如 深海之遗"},
             "monster_id":{**number(1,2147483647), "description":"按怪物战斗配置编号精确查关卡，type=enemy_skill 时查对应招式。"},
             "event_id":{**number(1,2147483647), "description":"按事件编号反查关卡，含选项可到达的后续事件。"},
             "initial_relic":{**S,"description":"按初始造物完整名称、游戏编号、档案 ID 或版本 ID 精确查关卡。"},
             "enemy":{**S, "description":"按完整敌人名称筛选关卡，保留「」等符号，如「赐福者」"},
             "series":{**S, "description":"关卡组，如 轮转间隙、幻梦深潜、月沼之镜"},
             "role": S, "rarity": S, "category": S, "limit": number(1, 50), "offset": number(0, 2147483647)
         })),
    tool("morimens_get", "按搜索返回的 ID 读取原始记录或指定部分。角色优先用 section，skills 含指令卡、"
         "狂气爆发、衍生卡 derived_cards 和衍生机制 derived_effects。后者没有牌面，按 member_ids 查具体选项。"
         "card_image 为牌面路径，card_image_variants 含双生等形态。角色或技能用 modifiers 查询超限、启灵、最终法则、天赋与灵知觉醒的来源和目标。included 表示已计入牌面，Soulforge 仅在星辰篇生效，天赋等级独立。"
         "造物 sets 返回套装成员、3 件和 6 件效果，variants 含强化关联。技能 level 为 1 至 6，天赋按各自上限，属性快照支持 1 和 10 至 90 的整十等级。"
         "故事 stories、外观 outfits、启灵 enlightens 只有 3 项，人格深化 deepening 的 level 为 +1 至 +12，potencies 为完整顺序。realm_rules 查询界域规则，王权神授用 forms 查两种形态的分段效果。同调率 affinity、升格 milestones、唤醒体升级经验 experience（level 为目标等级）。命轮通过叠位提升，不消耗升级经验。密契 pieces、怪物 combat_forms 和 enemy_skills。mode:traphase 的 arena 含赛季、段位和训练阵容。"
         "keywords 展开角色、技能、命轮、衍生牌或术语的关联解释。命轮 derived_cards 返回全部衍生牌，wheel_card 可通过 next_id 追踪变化，effect 按命轮强化档位读取。"
         "命轮 effect 的 level 为 0 至 15（纪念命轮无强化档位）。造物、钥令、角色维度影像 dimensional_image 与关卡初始造物 initial_relics 使用守密人等级 1 至 100。角色 builds 为社区配装。角色、命轮和钥令用 pvp 查看相位对弈效果。pvp_card 为单张对弈卡，pvp_state 可用 cards 反查相关卡牌。关卡 events 列出事件。用 event:编号 的 choices 查看选项、条件、奖励和后续事件。关卡 guide、stars、rewards、resonances、enemies 可查目标、星级、奖励、章节共鸣和敌人，浮动关卡的 level 表示守密人等级。关卡 node_list 含具名节点及初始造物，layouts、nodes、battles 为原始关联。", schema({
             "id": S, "section": {"type":"string","enum":list(SECTIONS)}, "level": number(0, 100)
         }, ("id",))),
    tool("morimens_stage_nodes", "按关卡 ID 读取中文节点、候选事件、战斗与敌人站位。先用 morimens_search 查 stage。"
         "六边格可用 x 和 y 查坐标和邻格，layout 是从 1 开始的布局序号。线性关卡用 step，分支可指定 segment 与 group_id。"
         "keyword 可按节点名、事件名、敌人或怪物编号查位置。战斗中的 record_id 指向怪物档案，enemy_form:加敌人编号可查实际配置。多项 options 和 battles 表示候选，不能当作同时发生。"
         "page 是相对于图鉴根目录的文件链接，打开可定位到对应节点。", schema({
             "id": {**S,"description":"如 stage:153550 或 153550"},
             "layout":number(1,999),"x":number(1,13),"y":number(1,8),"step":number(1,999),
             "segment":number(1,999),"group_id":number(1,2147483647),"keyword":S,
             "limit":number(1,100),"offset":number(0,2147483647)
         }, ("id",))),
    tool("morimens_materials", "计算单个角色升格和升级技能的材料总量。默认升格上限 10 到 60，"
         "技能等级 1 到 6，1 张指令卡和 1 个狂气爆发。只计算其中一类时将另一类区间设为相同起止等级。", schema({
             "id": S, "from_cap": CAP, "to_cap": CAP, "from_skill": number(1, 6), "to_skill": number(1, 6),
             "cards": number(0, 5), "exalt": number(0, 1)
         }, ("id",)))
]
DEFINITIONS = {t["name"]: t for t in TOOLS}
TIP = "离线国际服资料，含社区中文译文与历史数据。空值表示未收录。优先引用条目对应的来源和数值适用等级。"


def validate(name, args):
    if not isinstance(args, dict):
        raise ValueError("arguments must be an object")
    rules = DEFINITIONS[name]["inputSchema"]
    props = rules["properties"]
    if not all(k in props for k in args) or not all(k in args for k in rules["required"]):
        raise ValueError("unexpected or missing parameter")
    for k, v in args.items():
        rule = props[k]
        if "enum" in rule and v not in rule["enum"]:
            raise ValueError(f"{k}: invalid value")
        if rule["type"] == "string":
            if not isinstance(v, str) or not v.strip() or len(v) > 200:
                raise ValueError(f"{k}: expected nonblank string up to 200 characters")
        elif type(v) is not int or v < rule["minimum"] or v > rule["maximum"]:
            raise ValueError(f"{k}: integer out of bounds")


def run(name, args):
    validate(name, args)
    args = dict(args)
    with closing(query.connect()) as con:
        if name == "morimens_catalog":
            data = query.stats(con)
            data["note"] = TIP
            return data
        if name == "morimens_materials":
            return query.budget(con, args.pop("id"), **args)
        if name == "morimens_stage_nodes":
            args.setdefault("limit", 40)
            return query.stage_nodes(con, args.pop("id"), **args)
        if name == "morimens_get":
            key = args.pop("id")
            result = query.get(con, key, **args)
            if not result:
                return {"id": key, "found": False, "section": args.get("section"), "data": None, "note": TIP}
            if "data" in result:
                return {"found": True, "note": TIP, **result}
            return {"record": result, "found": True, "note": TIP}
        if "mode" in args:
            args["mode_scope"] = args.pop("mode")
        total, items = query.search(con, **args)
        offset = args.get("offset", 0)
        next_offset = offset + len(items)
        return dict(items=items, total=total, offset=offset, next_offset=next_offset if next_offset < total else None, note=TIP)



def mcp_content(value, error=False):
    result = {"content": [{"type": "text", "text": json.dumps(value, ensure_ascii=False)}], "isError": error}
    if not error and protocol in VERSIONS[:2]:
        result["structuredContent"] = value
    return result

def process(request):
    global protocol
    rid = request.get("id") if isinstance(request, dict) else None
    base = {"jsonrpc": "2.0", "id": rid}
    def error(code, message):
        return {**base, "error": {"code": code, "message": message}}
    if not isinstance(request, dict) or request.get("jsonrpc") != "2.0" or not isinstance(request.get("method"),str):
        return error(-32600, "Invalid request")
    if "id" not in request:
        return None
    method, params = request["method"], request.get("params", {})
    if not isinstance(params, dict):
        return error(-32602, "Invalid parameters")
    if method == "initialize":
        requested = params.get("protocolVersion")
        protocol = requested if requested in VERSIONS else VERSIONS[0]
        result = {"protocolVersion": protocol, "capabilities":{"tools":{}},
                  "serverInfo":{"name":"morimens-local","version":"3.0.0"},
                  "instructions":TIP}
    elif method == "ping":
        result = {}
    elif protocol is None:
        return error(-32002, "Server not initialized")
    elif method == "tools/list":
        result = {"tools": TOOLS}
    elif method == "tools/call":
        name = params.get("name")
        if not isinstance(name,str) or name not in DEFINITIONS:
            return error(-32602, "Unknown tool")
        try:
            result = mcp_content(run(name, params.get("arguments", {})))
        except ValueError as e:
            result = mcp_content({"error": str(e)}, True)
        except (OSError, KeyError, TypeError, sqlite3.Error):
            result = mcp_content({"error":"Local catalog unavailable or invalid; run build.py and validate data/catalog.json."}, True)
    else:
        return error(-32601, "Method not found")
    return {**base, "result":result}

protocol = None
if __name__ == "__main__":
    for line in sys.stdin.buffer:
        try:
            req = json.loads(line)
        except (ValueError, UnicodeError):
            res = {"jsonrpc":"2.0", "id":None, "error":{"code":-32700,"message":"Parse error"}}
        else:
            res = process(req)
        if res is not None:
            sys.stdout.buffer.write((json.dumps(res,ensure_ascii=False,separators=(",",":"))+"\n").encode("utf-8"))
            sys.stdout.buffer.flush()
