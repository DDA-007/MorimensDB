"""Local previews of public equipment effects at a given account level.
No imported expressions are evaluated. The preview uses zero additional mastery
and excludes the optional collection bonus. The raw coefficients remain queryable.
"""
from functools import lru_cache
from math import ceil, floor
from pathlib import Path
import json
import re

CURVE=Path(__file__).resolve().parent/"sources/atlas/account-level.json"
LEVELS=(1,*range(10,101,10))
PLACEHOLDER=re.compile(r"\[(?:\w+:)?(\w+)\]([%％]?)")


@lru_cache(maxsize=1)
def curve():
    return json.loads(CURVE.read_text("utf-8-sig"))


def amount(arg, account_level):
    if arg["kind"]=="fixed":
        return str(arg["value"])
    if arg["kind"]!="computed":
        raise ValueError("Unsupported equipment argument")
    if account_level not in range(1,101):
        raise ValueError("守密人等级为 1 至 100")
    info=curve()
    i=account_level-info["minLevel"]
    growth=info["stageGrow"][i]
    power=info["accountDamagePower"][i]/100
    base={"esotericResearchDepth":growth,"accountStageGrowth":growth,
          "occultResearchDepth":growth*power,"occultResearchMultiplier":power,
          "fixed":arg.get("baseValue")}[arg["baseFormula"]]
    value=base*arg.get("multiplier",1)
    rule=arg["formulaKey"]
    if rule=="primordiaPosseScaled":
        if arg["baseFormula"]!="fixed" and arg.get("baseRounding")!="none":
            value=ceil(value)
        if arg["rounding"]=="floor":
            value=max(1,floor(value+1e-9))
        elif arg["rounding"]=="ceil":
            value=ceil(value-1e-9)
    elif rule=="scaledCeilThenMultiply":
        value=ceil(value/arg.get("divisor",1))*arg["postMultiplier"]
        if arg.get("rounding")=="ceil":
            value=ceil(value)
    elif rule=="scaled":
        if arg.get("channel")!="Float" or arg.get("rounding")=="ceil":
            value=ceil(value-1e-9)
    else:
        raise ValueError(f"Unknown public formula {rule}")
    return f"{value:.10g}"


def describe(template, args, account_level=100):
    # A single argument can be used for both a count and a rate (e.g. 「24」).
    explicit_percent = {m[1] for m in PLACEHOLDER.finditer(template) if m[2]}
    def replace(m):
        arg=args[m[1]]
        percent = m[2] or (arg.get("suffix")=="%" and m[1] not in explicit_percent)
        return amount(arg, account_level)+("%" if percent else "")
    text=PLACEHOLDER.sub(replace,template)
    text=re.sub(r"([\u4e00-\u9fff]) +([\u4e00-\u9fff])",r"\1\2",text)
    text=re.sub(r"[ \t]+([。！？，、])",r"\1",text)
    text=re.sub(r" +"," ",text.replace("％","%"))
    return text.strip()


def preview(template,args):
    item={"description_zh":template,"effect_args":args,"effect":describe(template,args)}
    if any(a.get("kind")=="computed" for a in args.values()):
        levels={str(lv):describe(template,args,lv) for lv in LEVELS}
        if len(set(levels.values()))>1:
            item["effect_levels"]=levels
    return item


def read_effect(item,level):
    if level is None:
        level=100
    if not 1<=level<=100:
        raise ValueError("守密人等级为 1 至 100")
    return dict(account_level=level,effect=describe(item["description_zh"],item["effect_args"],level),
                condition="守密人等级基础值，额外界域精通为 0，未叠加收集增幅。")


def browser_values(cat):
    """Give the offline reader one numeric series per variable, never source expressions."""
    values={}
    for record in cat["records"]:
        if record["type"] not in ("relic","posse"):
            continue
        detail=record["details"]
        bonuses = [bonus for group in detail.get("sets", []) for bonus in group["bonuses"]]
        for item in [detail, *detail.get("variants",[]), *bonuses]:
            if not item.get("description_zh"):
                continue
            if item["effect"] != describe(item["description_zh"], item["effect_args"]):
                raise ValueError(f"Outdated equipment preview: {record['id']}")
            data={key:[amount(arg,lv) for lv in range(1,101)]
                  for key,arg in item["effect_args"].items() if arg["kind"]=="computed"}
            if data:
                values[item.get("id",record["id"])]=data
    return values
