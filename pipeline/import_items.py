"""Rebuild or check the Lumia Island item seed against DAK.GG while 13.3.0 is live."""
import argparse
from collections import Counter
from pathlib import Path
from pprint import pformat
import re

import requests

from seed_raw import RAW_CHARACTERS, RAW_ITEMS

ASSET_VERSION = "13.3.0"
VF_BLOOD = 401401
LEGEND_MATERIALS = {401208, 401209, 401304, 401403}
GRADES = {"Epic": "영웅", "Legend": "전설", "Mythic": "초월"}
STATS = {
    "공격력": "attackPower", "스킬 증폭": "skillAmp", "공격 속도": "attackSpeedRatio",
    "치명타 확률": "criticalStrikeChance", "최대 체력": "maxHp", "방어력": "defense",
    "쿨다운 감소": "cooldownReduction", "방어 관통": "penetrationDefense", "이동 속도": "moveSpeed",
    "모든 피해 흡혈": "lifeSteal", "체력 재생": "hpRegenRatio", "방해 효과 저항": "tenacity",
    "기본 공격 사거리": "attackRange", "생명력 흡수": "basicLifeSteal", "치명타 피해량": "criticalDamage",
    "주는 회복 증가": "healingRatio", "시야": "vision", "궁극기 쿨다운 감소": "ultimateCdr",
    "전술스킬 쿨다운 감소": "tacticalCdr",
}


def parse_stats(block: str) -> dict[str, float]:
    stats = {}
    for line in block.splitlines():
        line = re.sub("<[^>]+>", "", line).removeprefix("(고유) ").strip()
        adaptive = re.fullmatch(r"공격력 \+(\d+) 또는 스킬 증폭 \+(\d+)", line)
        if adaptive:
            ad, amp = map(int, adaptive.groups())
            if amp != 2 * ad:
                raise ValueError(line)
            stats["adaptiveForce"] = ad
            continue
        match = re.fullmatch(r"(레벨 당 )?(.+?) \+([\d.]+)(?:~([\d.]+))?(%?)", line)
        if not match:
            raise ValueError(f"Unrecognized item stat {line!r}")
        per_level, label, amount, maximum, percent = match.groups()
        key = STATS[label]
        value = float(amount)
        if per_level:
            if not maximum or abs(float(maximum) - 20 * value) > 1e-6:
                raise ValueError(line)
            value *= 18
        if percent and key in ("skillAmp", "penetrationDefense", "moveSpeed"):
            key += "Ratio"
        if percent or key in ("cooldownReduction", "ultimateCdr", "tacticalCdr"):
            value /= 100
        stats[key] = round(stats.get(key, 0) + value, 6)
    return stats


def extract(rows, english, weapons):
    result = []
    for row in sorted(rows, key=lambda r: r["id"]):
        weapon = row.get("weaponType")
        slot = "Weapon" if weapon in weapons else row.get("armorType")
        grade, code = row["grade"], row["id"]
        if slot not in ("Weapon", "Head", "Chest", "Arm", "Leg") or grade not in GRADES:
            continue
        materials = row.get("makeMaterials")
        if not materials:  # Non-craftable mode variants, e.g. Inquisitor 702601
            continue
        if not row["imageUrl"].endswith(f"/{ASSET_VERSION}/ItemIcon_{code}.png"):
            raise ValueError(f"Unexpected asset version or icon for {code}")
        header, block, *effects = row["tooltip"].split("\n\n")
        if not header.startswith(GRADES[grade] + " /") or (grade == "Mythic") != (VF_BLOOD in materials):
            raise ValueError(f"Grade/recipe mismatch for {code}")
        if grade == "Epic" and LEGEND_MATERIALS.intersection(materials):
            raise ValueError(f"Legend material on Epic {code}")
        passives = []
        for effect in effects:
            if effect.startswith("<b>"):
                name, _, desc = re.sub("<[^>]+>", "", effect).partition("\n")
                passives.append((name.strip(), " ".join(desc.split())))
        unique = [key for line in block.splitlines() if "(고유)" in line for key in parse_stats(line)]
        growth = [key for line in block.splitlines() if "레벨 당" in line for key in parse_stats(line)]
        result.append(dict(code=code, nameKo=row["name"].strip(), nameEn=english[code].strip(),
                           slot=slot, weaponType=weapon, grade=grade, materialCodes=materials,
                           stats=parse_stats(block), passives=passives))
        if unique:
            result[-1]["uniqueStats"] = unique
        if growth:
            result[-1]["levelStats"] = growth
    return result


def fetch(table, lang="ko"):
    response = requests.get(f"https://er.dakgg.io/api/v1/data/{table}", params={"hl": lang}, timeout=30)
    response.raise_for_status()
    return response.json()[table]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    weapons = {w for c in fetch("characters") if c["id"] in RAW_CHARACTERS for w in c["masteries"]}
    items = extract(fetch("items"), {i["id"]: i["name"] for i in fetch("items", "en")}, weapons)
    print(ASSET_VERSION, len(items), Counter(i["grade"] for i in items),
          "adaptive:", sum("adaptiveForce" in i["stats"] for i in items))
    if args.write:
        path = Path(__file__).with_name("seed_raw.py")
        text = path.read_text(encoding="utf8")
        path.write_text(text[:text.index("RAW_ITEMS =")] + "RAW_ITEMS = " +
                        pformat(items, sort_dicts=False, width=140) + "\n\n" + text[text.index("RAW_TRAITS ="):],
                        encoding="utf8")
    elif items != RAW_ITEMS:
        raise SystemExit("Item seed differs from the live table")
