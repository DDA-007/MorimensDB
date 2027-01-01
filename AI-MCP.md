# 用 AI 查询忘却前夜图鉴

## 选择读取方式

| AI 能使用的工具 | 最短路径 |
| --- | --- |
| 聊天、上传附件 | 网页中点「复制资料」「复制节点」「复制路线」或「导出」。将文字或单条 JSON 交给 AI。 |
| 能读取已打开网页的工具 | 对地图页读取可访问名称，或解析 `document.getElementById('stage-data').textContent` 中的 JSON。它和「导出」的当前关卡数据一致，选点和切换布局时会更新。 |
| 可读取本地文件 | 直接读 JSONL 或 SQLite。推荐先用 `query.py` 定位 ID，再取所需字段。 |
| 可启动本地 stdio MCP 的客户端 | 添加下方的服务配置。每次调用只读当前 SQLite 快照，不启动网络端口。 |

普通聊天窗口看不到你的磁盘。打开网页不会自动把图鉴发给模型。若将导出的资料交给云端 AI，发送给它的内容将由该服务处理。

## 找到地图中的一个节点

在项目目录运行以下命令。使用 Python 3.10 或更高版本及标准库即可，输出为 UTF-8 JSON。

```powershell
python query.py --type stage --category 融灾 --period 76 --wave 2 --difficulty SSS
python query.py --id stage:153550 --section node_list
python query.py --id stage:153550 --x 5 --y 7
python query.py --id stage:153550 --node 赐福者
python query.py --type stage --enemy "「赐福者」"
```

本期第二禁区 SSS 对应 `stage:153550`。第一布局 `(5, 7)` 是精英「超脱之俯仰」，`(8, 7)` 是最终战「赐福者」。查询返回的 `items[].page` 是相对于本目录的链接，例如 [精英所在位置](index.html#map/153550?layout=1&x=5&y=7)。在本机使用时保留 `#` 和后面的全部参数。

```powershell
python query.py --type stage --category 主线 --chapter 忘却篇 --chapter-number 1 --stage-number 6 --difficulty 困难
python query.py --type stage --category 日常挑战 --chapter 星辰篇 --style 24 --difficulty 12
python query.py --type stage --category 无光之境 --zone 深海之遗 --series 轮转间隙 --floor 4 --variant 4
python query.py --type stage --category 融灾 --period 76 --difficulty 癫狂
python query.py --id stage:34718 --layout 2 --x 6 --y 3
python query.py --id stage:70936 --step 2
python query.py --id stage:129163 --segment 3 --group-id 129137 --step 1
```

前三条依次返回 `stage:7838`、`stage:74976`、`stage:23656`。融灾使用 `--difficulty 癫狂`。当前快照共 45 关，包含第 68、69 期的原名记录。兼容参数 `--difficulty G` 只筛选原编号为 G1 至 G5 的 35 关。`--wave 1` 到 `--wave 5` 对应五个禁区。`--enemy` 要求敌人的完整名称，含书名标记，默认排除测试关。只知道部分名字时用普通关键词搜索，再用 `--node` 定位关内节点。

### 阅读节点

- 关卡文件的 `node_list` 逐位置列出中文节点。网页导出还带 `selection`，其中包含当前选点的坐标或步骤、候选内容和回到该位置的相对页面地址。命令行的节点查询及 MCP 的 `morimens_stage_nodes` 直接返回 `items`。
- `kind=hex` 使用 `layout` 布局序号，从 1 开始。`layout_id` 为原始编号。不要根据 JSON 对象键的排序推断布局顺序。横坐标 `x` 从 1 到 13 向右递增，纵坐标 `y` 从 1 到 8 向上递增，奇数行右移半格。未指定布局时，同一坐标会逐布局返回。
- 六边格查坐标时会区分 `node`、`wall`、`unmarked`。`adjacent` 只列几何相邻格。空白格没有明确的可通行标记。门锁、单行密道、隧道方向和进入条件需要另行核实。六边格位置在数组中的顺序不代表行走顺序。
- `kind=chain` 的 `step` 从 1 开始按顺序读取。`kind=branch` 先按 `segment` 分段，再按 `group_id` 选组，`step` 为组内顺序。`random_branch=true` 表示该段存在随机分支。不要把不同组串成一条必经路线。
- 每个位置的 `options` 包含节点名 `name`、类型 `type_id`、说明 `description`，有数据时含 `node_id`、事件名 `title` 和 `battles`。同格多个选项或多场候选战斗需要分别列出。相同记录按来源顺序保留，无法从重复次数推断实际概率。只标「事件」的格子没有具体剧情。列车指令节点沿用所在组的名称，如「一阶段开启共鸣」。
- 战斗中的 `enemies` 是同一队敌人，每个敌人的 `position` 是来源站位编码，可能为负数。它与地图的 `x,y` 分属两套坐标。只依据已有内容解释，不把缺少数据的数值当 0。
- 当前快照含 5,439 条关卡记录、77,759 个位置、84,730 条候选。网页隐藏 10 条 `series=测试` 的记录。没有网页入口的测试关可通过 AI 文件查询。

可直接给 AI 这段要求。

> 查第 76 期融灾第二区 SSS。请按布局列出起点、精英、最终战、钥匙和门扉的坐标，说明候选事件及每场可能遇到的敌人。列出对应的本地页面链接。若无法确认通行方向，不要自行推测路线。

## 角色、技能、装备和养成

```powershell
python query.py --stats
python query.py "神王图鲁" --type character
python query.py "覆世狂澜" --type skill --level 6 --limit 1
python query.py --id character:awakener-0063 --section cards --level 6
python query.py --id character:awakener-0063 --section forms --level 6
python query.py --id form.theophany.departure.morimens --section effect --level 6
python query.py --id character:awakener-0063 --section stats --level 60
python query.py --id character:awakener-0063 --budget --from-cap 10 --to-cap 60 --from-skill 1 --to-skill 6 --cards 1 --exalt 1
python query.py --id character:awakener-0001 --section builds
python query.py --id wheel:wheel-0185 --section effect --level 15
python query.py --id relic:relic-0067 --section effect --level 50
python query.py --id posse:posse-0065 --section effect --level 50
python query.py --id enemy:300c-32-34-300d --section map_encounters
```

| 需要的内容 | 选择的 `section` |
| --- | --- |
| 常规战斗 | `cards`、`exalts`、`derived_cards`，或用 `skills` 一起读取。`talents` 与 `enlightens` 单独查，`forms` 含诞临权能和强化。 |
| 培养与档案 | `stats`、`materials`、`profile`、`animation`、`related`、`builds`。`pvp` 返回相位对弈资料。 |
| 命轮 | `effect` 或 `enhancement`。`level=0..3` 对应 E0 至 E3，`4..15` 对应 E3 + 1 至 E3 + 12。`recommended_for` 反查社区推荐。 |
| 其他 | 密契用 `sets`，刻印用 `variants`，造物和钥令用 `effect` 或 `variants`，怪物用 `map_encounters`。 |

属性快照支持 1 级和 10 至 90 的整十等级，升格材料覆盖上限 10 至 60。指令卡及狂气爆发等级通常为 1 至 6，天赋以各自的 `max_level` 为准。`level_independent` 表示固定效果。超限爆发可能同时出现在 `exalts` 和 `enlightens`，不要重复叠加。`forms` 和常态数值分开计算。诞临「忘却前夜」在 6 级为 8,000%，启灵 Ⅲ 强化后为 24,000%，强化结果与基础值不能相加。

造物和钥令接受 1 至 100 的守密人等级，默认 100，额外界域精通和收集加成均为零。`effect_levels` 保存抽样预览。`--level` 通过本地曲线计算中间等级。配装推荐来自社区，`related` 仅表示资料关联。相位对弈有独立资料范围，可用 `--mode pvp` 筛选。

## 牌面与造物套装

```powershell
python query.py --id character:awakener-0060 --section derived_cards
python query.py --type relic --category 凋亡
python query.py "融灾禁区" --type relic
python query.py --id relic:relic-0220 --section variants --level 70
python query.py --id relic:relic-0164 --section sets --level 70
python query.py --id stage:153490 --section initial_relics --level 70
```

- 指令卡、狂气爆发、衍生卡和对弈卡牌的 `card_image` 是相对于图鉴根目录的逻辑路径。`card_image_kind` 为 `awakener` 时使用通用角色卡图，`dedicated` 表示已核对的专属图，`shared` 表示未能单独核对的衍生条目沿用角色卡图。查询卡牌时保留卡名、类别、费用与效果，不要通过相同图片合并卡牌。
- 用 `from content_reader import read_image` 后调用 `read_image(card["card_image"])`，可统一获取独立文件和分组存储的 WebP 图像字节。「24」的四张双形态指令卡在 `card_image_variants` 中给出人格名 `label` 和路径 `path`。
- 造物的 `variants[].group_zh` 表示所属类型。按具体变体的 `set_id` 关联 `details.sets`，按 `set_points` 累积件数，阈值见 `bonuses[].pieces`。同一造物在忘却篇和星辰篇可有不同分类。仅在变体有对应 `set_id` 时应用套装效果。`upgrade_to` 与 `upgraded_from` 为同一档案里的关联变体编号。
- 搜索「融灾禁区」返回 104 份造物档案。按 `variants[].acquisition_modes` 匹配具体获取途径时得到 114 个版本。`initial_stage_count` 记录该版本在融灾关卡中作为初始造物出现的关卡数。空的获取途径数组表示来源待确认。
- 重现网页筛选时，在同一个版本内判断篇章 `category_zh`、品质 `tier_zh`、类型 `group_zh` 和获取途径。同一条件内取并集，条件之间取交集。筛选后按 `relic_id` 去重，再计数和分页。图鉴中的 338 件造物含 638 个版本。不同造物可能共用图片。
- 网页导出的造物 JSON 在完整档案外附带 `selection`。读取当前版本时优先使用其中的 `variant_id`、`name`、`account_level`、`effect`、`set_bonuses` 和 `page`。`details.variants` 保留全部版本。下方的 `relic_variants` 视图使用相同的 `variant_id`，可与关卡初始造物关联。
- `--section sets` 返回当前守密人等级下的 3 件与 6 件效果、同套造物和变体链接。处决套装在 70 级时每回合分别提供 30 和 90 点力量。第 76 期第一禁区的癫狂关卡包含「失声唱机+」，其 `set_bonuses` 属于凋亡套装。

## 初始造物与角色影像

```powershell
python query.py --id stage:153394 --section initial_relics --level 50
python query.py --id stage:153394 --layout 1 --x 3 --y 6
python query.py "古怪钩爪" --type stage --period 76 --difficulty SSS
python query.py --id character:awakener-0063 --section dimensional_image
python query.py --id character:awakener-0063 --section animation
python query.py --id character:awakener-0060 --section animation
```

- `initial_relics` 给出本关实际的造物编号、条目 ID、变体 ID、名称、品质和效果。相同波次的不同难度可能有不同造物。关卡节点查询也会携带这组数据，默认守密人等级为 100。
- `dimensional_image` 是当前唤醒体的专属造物。角色的 `details.dimensional_image_id` 可直接关联造物记录。
- `animation` 中的 `viewer.actions` 是角色动作名，额外外观或形态见 `viewer.alternate.actions`。`viewer.archive` 指向当前角色的静态动作分片。`local_videos` 的 `src` 是相对图鉴根目录的 MP4 路径，`label` 是演出名称。同一视频可以关联不同角色。

## 资料库与相位对弈

[全部资料](https://dda-007.github.io/MorimensDB/#all)对应 `--type book` 或 `--type 全部资料`，包含 590 个不同的条目 ID。造物和刻印在条目内保留各版本。[相位对弈](https://dda-007.github.io/MorimensDB/#pvp)对应 `--type pvp` 或 `--type 相位对弈`，包含 60 套唤醒体卡组、141 张命轮、54 张钥令和 88 条对弈词条。`--mode pvp` 按适用模式检索，还会命中单张卡牌索引和玩法介绍。

```powershell
python query.py --type book --limit 5
python query.py --type pvp --limit 5
python query.py "迷宫陷阱" --type pvp_kit
python query.py --type pvp_wheel --cost 0
python query.py --type pvp_card --cost X
python query.py --id pvp_card:145975
python query.py --id pvp_state:146154 --section cards
python query.py --id pvp_posse:45254 --section derived_cards
python query.py --id pvp_kit:caraboo --section skills
python query.py --id character:awakener-0060 --section pvp
python query.py --id wheel:wheel-0003 --section pvp
```

- 对常规角色、命轮和钥令使用 `--section pvp` 查询对应的对弈档案。没有关联档案时返回 `null`。`pvp_kit` 的 `details.deck_skill_ids` 含两张打击和三张技能，`exalt_skill_id` 单列狂气爆发。`traphase_cards` 的 5 行按技能编号去重，张数由 `count` 给出。`traphase_derived` 单列衍生卡、抉择效果和爆发升级。
- `pvp_card` 按游戏技能编号索引 526 条记录，含 300 个卡组技能、141 张命轮、54 张钥令及 31 条衍生和变化。`owner_ids` 记录全部来源，`keywords` 附词条定义，`linked_cards` 可继续查找关联技能，`page` 可定位到网页上的卡牌。`pvp_state` 用 `--section cards` 反查相关卡牌。
- `cost` 为数字时同时读取 `cost_unit`。`null` 表示未标费，区别于实际的 0 费。`cost="X"` 时用 `scaling.base + scaling.per_point × X` 计算消耗算力对应的基础值。例如「告死魔弹」消耗 4 点算力，基础伤害为 48，破绽加成另计。
- 资料按 2026-12-30 国际服快照整理。已校订的旧译名可用于搜索。不同模式请分别读取技能效果，不要套用常规等级和命轮强化数值。

## 本地 MCP 服务

在支持 `stdio` 的客户端添加以下配置。路径使用本机项目目录，移动图鉴后请更新。配置格式按所用客户端调整。无需在后台常驻启动第二个服务。此项目未改动你的客户端配置。

```json
{
  "mcpServers": {
    "morimens-local": {
      "command": "python",
      "args": ["-B", "-X", "utf8", "/path/to/MorimensDB/mcp_server.py"]
    }
  }
}
```

| 工具 | 示例参数 |
| --- | --- |
| `morimens_catalog` | `{}` |
| `morimens_search` | `{"type":"stage","category":"融灾","period":76,"difficulty":"SSS","wave":2}` |
| `morimens_search` | `{"type":"pvp_card","mode":"pvp","cost":"X"}` |
| `morimens_get` | `{"id":"character:awakener-0063","section":"cards","level":6}` 或 `{"id":"pvp_state:146154","section":"cards"}` |
| `morimens_stage_nodes` | `{"id":"stage:153550","layout":1,"x":5,"y":7}` 或 `{"id":"153550","keyword":"精英"}` |
| `morimens_materials` | `{"id":"character:awakener-0063","from_cap":10,"to_cap":60,"cards":1,"exalt":1}` |

搜索先返回 `items`、`total`、`next_offset`。将非空的 `next_offset` 作为下次的 `offset`。搜索每页默认 20 项、最多 50 项，关卡节点工具默认 40 个位置、最多 100 个。`difficulty` 始终传字符串，例如 `"12"`。`morimens_get` 的分区结果位于 `data`，完整记录位于 `record`。使用 `found` 区分记录不存在和某个分区没有内容。

## 直接读取文件

| 文件 | 内容 |
| --- | --- |
| `data/records.jsonl` | 每行一份档案。包含来源、别名、关联、养成、技能与额外的地图同名敌人关联。 |
| `data/skills.jsonl` | 每行一条技能索引，含 `character_id`、分组、逐级效果和来源。 |
| `data/pvp_cards.jsonl` | 每行一个对弈技能编号，包含名称、费用、效果、牌面、词条、来源和页面链接。 |
| `data/stages.jsonl` | 每行一关。所有布局、节点名、候选敌人和分支已展开。 |
| `data/maps.json` | 共享地图表。用布局、节点、战斗和敌人编号查表，可另查墙格及基础数值。 |
| `data/morimens.sqlite3` | SQLite 快照，`PRAGMA user_version` 为 3。只读打开即可。 |

```sql
SELECT card_id, section, name, image, image_kind
FROM card_faces WHERE character_id = 'character:awakener-0060';

SELECT c.id, c.name, c.cost, c.cost_unit, c.effect, o.record_id
FROM pvp_cards c JOIN pvp_card_owners o ON o.card_id = c.id
WHERE c.cost = 'X';

SELECT name, tier, set_points, upgrade_to, upgraded_from
FROM relic_set_members WHERE set_name = '凋亡';

SELECT relic_id, variant_id, name, group_name, effect
FROM relic_variants
WHERE chapter = '星辰篇' AND tier = '金' AND group_name IN ('原初', '主宰');

SELECT COUNT(DISTINCT relic_id) AS relics, COUNT(*) AS versions
FROM relic_variants WHERE chapter = '星辰篇';

SELECT variant_id, name, label, initial_stage_count
FROM relic_variants
WHERE '融灾禁区' IN (SELECT value FROM json_each(acquisition_modes))
ORDER BY initial_stage_count DESC, variant_id;

SELECT set_name, pieces, effect FROM relic_set_bonuses ORDER BY set_id, pieces;

SELECT layout, x, y, option_number, name, description, battles_json
FROM stage_nodes
WHERE stage_id = 'stage:153550' AND x = 5 AND y = 7;

SELECT stage_id, segment, group_id, step, name, title
FROM stage_nodes
WHERE stage_id = 'stage:129163' AND segment = 3
ORDER BY group_id, step;

SELECT name, json_extract(effects_json, '$[5]') AS level_6
FROM skills
WHERE character_id = 'character:awakener-0063' AND section = 'cards'
ORDER BY position;
```

`stage_nodes` 每行是一个候选。统计不同位置时用 `option_number=1`。原始档案 JSON 的 `schema_version` 为 1，和 SQLite 的结构版本分开维护。查询结果附有来源链接与适用条件，建议保留它们供读者核对。
