"""Verified Eternal Return seed dataset for weekly patches 13.3 (current) and 13.2 (previous).

Data provenance
---------------
* ``seed_raw.py`` (auto-extracted): items / traits / character base stats / skill names + icon codes, taken from the
  official 13.3.0 game data tables (Korean tooltips).  Every icon code was verified HTTP 200 on the official CDN.
* This module adds the *knowledge base* that raw tables do not carry: representative skill coefficients (see SPEC.md for sources and assumptions),
  combat profiles, archetypes, trait affinities, passive tag classification, and the real 13.2 -> 13.3 balance deltas
  taken from the official patch notes (13.3: playeternalreturn.com/posts/news/4006, 13.2: .../3982).

Public API: ``build_seed_snapshot(version)``, ``SEED_VERSIONS``, ``PATCH_META``.
"""
from __future__ import annotations

import copy
import re
from typing import Any

from seed_raw import RAW_CHARACTERS, RAW_ITEMS, RAW_TRAITS

ASSET_VERSION = "13.3.0"
ASSET_BASE_URL = f"https://cdn.dak.gg/assets/er/game-assets/{ASSET_VERSION}"
SEED_VERSIONS = ["13.3", "13.2"]

PATCH_META: dict[str, dict[str, str]] = {
    "13.3": {
        "releaseDate": "2026-12-10",
        "sourceTitle": "2026.12.10 - 13.3 패치노트",
        "sourceUrl": "https://playeternalreturn.com/posts/news/4006",
        "previous": "13.2",
    },
    "13.2": {
        "releaseDate": "2026-11-26",
        "sourceTitle": "2026.11.26 - 13.2 패치노트",
        "sourceUrl": "https://playeternalreturn.com/posts/news/3982",
        "previous": "",
    },
}

# --------------------------------------------------------------------------------------------------------------
# Passive classification
# --------------------------------------------------------------------------------------------------------------
_EXCLUSIVE_TAGS = {
    "intent", "corruption", "curse", "swift_strides", "fervor", "healing_reduction",
    "radiance", "smite", "cooldown_cap", "thorns",
}


def classify_passive(name: str, desc: str) -> list[str]:
    """Map an item passive (Korean name + tooltip) onto SPEC ``PassiveTag`` values."""
    tags: list[str] = []
    text = f"{name} {desc}"
    if "의념" in name:
        tags.append("intent")
    if "부패" in name:
        tags.append("corruption")
    if "저주" in name:
        tags.append("curse")
    if "신속" in name or "순풍" in name:
        tags.append("swift_strides")
    if "열정" in name:
        tags.append("fervor")
    if "치유 감소" in name:
        tags.append("healing_reduction")
    if "가시" in name or "반사" in text or "리플렉션" in name:
        tags.append("thorns")
    if "광휘" in name or "불꽃 결계" in name or "겁화" in name:
        tags.append("radiance")
    if "선고" in name or "처형" in text or "뇌명 집행" in name:
        tags.append("smite")
    if "쿨다운 감소" in desc and ("최대치" in desc or "상한" in desc):
        tags.append("cooldown_cap")
    if "보호막" in desc and "치유 감소" not in name:
        tags.append("shield_boost")
    if ("이동 속도" in desc and "감소" in desc) or any(k in text for k in ("한파", "둔화", "기절", "속박", "에어본", "이동 방해", "침묵")):
        tags.append("cc_enhance")
    if name == "풀 가동" or ("기본 공격" in desc and ("스킬 피해" in desc or "추가 피해" in desc) and "반사" not in desc):
        tags.append("on_hit")
    if any(k in name for k in ("영혼 수확", "차원 균열", "충전 - 섬광", "달인", "파열", "마탄", "분쇄", "파쇄", "크리티컬", "겁화", "타임 엣지", "과부하", "명중")):
        tags.append("burst_amp")
    if any(k in text for k in ("흡혈", "체력을 회복", "회복합니다", "재생")) and "치유 감소" not in name:
        tags.append("sustain_drain")
    seen: list[str] = []
    for t in tags:
        if t not in seen:
            seen.append(t)
    return seen


def _power_value(grade: str, name: str, desc: str, tags: list[str]) -> float:
    base = {"Epic": 2.0, "Legend": 4.0, "Mythic": 6.0}[grade]
    if "치유 감소" in name:
        return 3.0
    base += min(2.0, len(desc) / 140.0)
    base += 0.3 * min(len(tags), 3)
    return round(min(10.0, base), 1)


def _build_passives(raw_item: dict[str, Any], desc_subs: list[tuple[str, str]] | None = None) -> list[dict[str, Any]]:
    out = []
    for n, (name, desc) in enumerate(raw_item["passives"]):
        if desc_subs:
            for new, old in desc_subs:
                if new in desc:
                    desc = desc.replace(new, old)
        tags = classify_passive(name, desc)
        unique = next((t for t in tags if t in _EXCLUSIVE_TAGS), None)
        out.append({
            "id": f"p{raw_item['code']}_{n}",
            "nameKo": name,
            "descriptionKo": desc or name,
            "tags": tags,
            **({"uniqueGroup": unique} if unique else {}),
            "powerValue": _power_value(raw_item["grade"], name, desc, tags),
        })
        if "corruption" in tags:
            match = re.search(r"대상 최대 체력의 ([\d.]+)\(\+스킬 증폭의 ([\d.]+)%\)%.*?(\d+)초 동안", desc)
            if not match:
                raise ValueError(f"Unknown corruption formula for {raw_item['code']}")
            base, amp, seconds = match.groups()
            out[-1]["corruption"] = dict(base=round(float(base) / 100, 7),
                                         amp=round(float(amp) / 10000, 7), seconds=int(seconds))
    return out


# --------------------------------------------------------------------------------------------------------------
# Real 13.2 -> 13.3 item deltas (official 13.3 patch notes).  `old` values are the 13.2 state.
#   stats_old : stat key -> value in 13.2
#   subs      : (text in 13.3 tooltip, text in 13.2 tooltip) pairs for passive descriptions
# --------------------------------------------------------------------------------------------------------------
ITEM_DELTAS_133: dict[int, dict[str, Any]] = {
    **{code: dict(change="nerf", stats_old={}, subs=[
        ("20(+추가 공격력의 50%)(+캐릭터 레벨 * 3)", "40(+추가 공격력의 50%)(+캐릭터 레벨 * 5)"),
        ("100(+공격력의 60%)", "100(+공격력의 55%)")],
        summary="징벌 피해량 감소 및 보호막 공격력 계수 55% → 60%") for code in (102504, 111504, 111701)},
    202510: dict(change="adjust", stats_old={}, subs=[("10(+공격력의 20%)(+치명타", "20(+공격력의 25%)(+치명타"), ("이동 속도가 10% 증가", "이동 속도가 8% 증가")],
                 summary="고스트 포착 - 표식 제거 피해량 20(+공격력의 25%) → 10(+공격력의 20%), 이동 속도 증가 8% → 10%"),
    202513: dict(change="nerf", stats_old={}, subs=[("5(+방어 관통의 50%)(+추가 공격력의 8%)", "10(+방어 관통의 50%)(+추가 공격력의 10%)")],
                 summary="슈팅스타 자켓 자상 - 피해량 10(+추가 공격력의 10%) → 5(+추가 공격력의 8%)"),
    202532: dict(change="buff", stats_old={"skillAmp": 100.0}, subs=[], summary="제너레이터 스킬 증폭 +100 → +105"),
    202504: dict(change="buff", stats_old={"defense": 18.0}, subs=[], summary="버건디 47 방어력 18 → 20"),
    201522: dict(change="buff", stats_old={}, subs=[("(쿨다운 10초)", "(쿨다운 13초)")], summary="커맨더 헤드셋 타겟팅 포드 쿨다운 13초 → 10초"),
    203406: dict(change="buff", stats_old={"attackPower": 22.0}, subs=[], summary="기사의 신조 공격력 22 → 23"),
    705619: dict(change="buff", stats_old={"maxHp": 230.0}, subs=[], summary="별 조각 최대 체력 230 → 250"),
    203508: dict(change="buff", stats_old={"maxHp": 200.0}, subs=[], summary="샤를마뉴의 방패 최대 체력 200 → 220"),
    205504: dict(change="buff", stats_old={}, subs=[("12초마다", "15초마다"), ("중첩 4개를", "중첩 3개를"), ("최대 25중첩", "최대 20중첩")],
                 summary="오르비스 마력 씨앗 - 최대 중첩 20 → 25, 중첩 획득 쿨다운 15초 → 12초, 중첩 획득량 3 → 4"),
    205306: dict(change="buff", stats_old={}, subs=[("크레딧 10당", "크레딧 15당")], summary="해적의 증표 금화 주머니 - 공격력 증가량 크레딧 15당 1 → 10당 1"),
    204508: dict(change="nerf", stats_old={"attackPower": 25.0}, subs=[], summary="미라지 워커 공격력 25 → 24"),
}
# 13.2 notes (changes that shipped *in* 13.2, applied to items that exist in this dataset)
ITEM_CHANGES_132: dict[int, tuple[str, str]] = {
    202510: ("nerf", "고스트 포착 - 표식 제거 피해량 40 → 20"),
    202513: ("nerf", "슈팅스타 자켓 방어 관통 12 → 10"),
    201518: ("nerf", "쿼드 아이 공격력 25 → 24"),
}

# 13.3 balance changes on traits (descriptions carry the numeric value so the two snapshots really differ)
TRAIT_NOTES = {
    "13.3": {7011401: ("buff", "모든 피해 흡혈 증가 {v}", "2%", "1%", "들개 탈 모든 피해 흡혈 증가 1% → 2%"),
             7010701: ("buff", "쿨다운 {v}", "9초", "10초", "상처 악화 쿨다운 10초 → 9초")},
    "13.2": {7300101: ("buff", "적 실험체 및 소환수 공격 시 추가 피해량 {v}", "33~90", "32~70", "스텔라 차지 추가 피해량 32~70 → 33~90"),
             7111101: ("buff", "피해 감소 {v}", "6(+레벨*0.5)%", "5(+레벨*0.5)%", "경계심 피해 감소 5(+레벨*0.5)% → 6(+레벨*0.5)%"),
             7111201: ("nerf", "방어력 증가 주기 {v}", "2일차 낮 이후 90초", "2일차 낮 이후 80초", "담금질 2일차 낮 이후 80초마다 → 90초마다 방어력 1 증가"),
             7110801: ("buff", "매일 밤 가젯 에너지 추가 획득량 {v}", "15", "10", "캠핑 가이드 가젯 에너지 추가 획득량 10 → 15")},
}

# --------------------------------------------------------------------------------------------------------------
# Traits knowledge base: id -> (statAffinities, passiveSynergies, playstyleTags)
# --------------------------------------------------------------------------------------------------------------
TRAIT_GROUP_KO = {"Havoc": "파괴", "Chaos": "카오스", "Fortification": "저항", "Support": "지원"}
TRAIT_KB: dict[int, tuple[dict[str, float], list[str], list[str]]] = {
    # Havoc Core / Sub1 / Sub2
    7000201: ({"attackPower": .6, "skillAmp": .6, "penetrationDefenseRatio": .7}, ["on_hit", "burst_amp"], ["burst"]),
    7000401: ({"lifeSteal": .9, "attackPower": .6, "skillAmp": .6, "attackSpeedRatio": .4}, ["sustain_drain"], ["sustained", "bruiser"]),
    7000601: ({"attackSpeedRatio": .9, "moveSpeed": .4, "criticalStrikeChance": .4}, ["fervor", "on_hit"], ["as_amp", "sustained", "crit"]),
    7000701: ({"attackSpeedRatio": .9, "attackPower": .5, "criticalStrikeChance": .3}, ["on_hit", "fervor"], ["as_amp", "burst", "crit", "ranged"]),
    7010501: ({"attackPower": .5, "skillAmp": .5, "maxHp": .2}, ["burst_amp"], ["burst"]),
    7010901: ({"lifeSteal": .8, "maxHp": .4}, ["sustain_drain"], ["sustained", "bruiser"]),
    7011001: ({"attackPower": .6, "skillAmp": .6, "penetrationDefenseRatio": .3}, ["smite"], ["burst"]),
    7011501: ({"attackSpeedRatio": .3}, ["healing_reduction"], ["sustained"]),
    7011101: ({"attackPower": .8, "skillAmp": .8}, [], ["full_amp", "burst"]),
    7011201: ({"maxHp": .9, "defense": .3}, [], ["tank", "bruiser"]),
    7011301: ({"attackSpeedRatio": .9}, ["fervor"], ["as_amp", "sustained"]),
    7011401: ({"lifeSteal": .9}, ["sustain_drain"], ["sustained", "bruiser"]),
    # Chaos
    7300101: ({"skillAmp": .7, "attackPower": .6, "attackSpeedRatio": .5, "cooldownReduction": .4}, ["on_hit", "burst_amp", "intent"], ["burst", "cdr"]),
    7300201: ({"skillAmp": .9, "attackPower": .5}, ["burst_amp", "corruption", "healing_reduction"], ["burst", "full_amp", "ranged"]),
    7000501: ({"skillAmp": .9, "attackPower": .4, "cooldownReduction": .4}, ["burst_amp", "curse"], ["burst", "full_amp", "cdr", "ranged"]),
    7300301: ({"moveSpeed": .9, "attackSpeedRatio": .4}, ["swift_strides"], ["sustained", "melee"]),
    7310201: ({"skillAmp": .3, "hpRegenRatio": .5, "cooldownReduction": .3}, ["sustain_drain"], ["sustained", "cdr"]),
    7010701: ({"skillAmp": .5, "attackPower": .5}, ["corruption", "curse"], ["sustained"]),
    7310401: ({"penetrationDefenseRatio": .9, "penetrationDefense": .9}, ["burst_amp"], ["burst", "crit"]),
    7310601: ({"attackSpeedRatio": .8, "skillAmp": .6, "attackPower": .6}, ["on_hit", "intent", "fervor"], ["as_amp", "sustained"]),
    7310101: ({"attackPower": .7, "skillAmp": .7}, [], ["burst", "full_amp"]),
    7310301: ({"cooldownReduction": .9}, ["cooldown_cap"], ["cdr", "full_amp"]),
    7310501: ({"cooldownReduction": .6, "skillAmp": .5, "attackPower": .5}, ["burst_amp", "cooldown_cap"], ["cdr", "burst"]),
    7310701: ({"attackPower": .6, "skillAmp": .6, "maxHp": .5}, [], ["bruiser", "burst"]),
    # Fortification
    7100101: ({"defense": .9, "maxHp": .6}, ["cc_enhance"], ["tank", "bruiser", "melee"]),
    7100201: ({"defense": .7, "tenacity": .9, "maxHp": .4}, ["shield_boost"], ["tank", "bruiser", "melee"]),
    7100401: ({"maxHp": .9, "defense": .6, "tenacity": .5}, ["shield_boost"], ["tank", "sustained"]),
    7100501: ({"maxHp": .8, "defense": .8}, ["thorns"], ["tank", "bruiser"]),
    7110101: ({"defense": .8}, ["shield_boost"], ["tank"]),
    7111001: ({"defense": .8, "maxHp": .4}, [], ["tank", "bruiser"]),
    7110701: ({"defense": .5, "maxHp": .5}, ["shield_boost"], ["tank", "bruiser"]),
    7111101: ({"defense": .5, "maxHp": .6}, [], ["tank"]),
    7110401: ({"tenacity": .9}, [], ["tank", "bruiser"]),
    7110601: ({"hpRegenRatio": .7, "maxHp": .2}, ["sustain_drain"], ["sustained"]),
    7110201: ({"defense": .5, "maxHp": .4}, [], ["bruiser"]),
    7111201: ({"defense": .9, "maxHp": .3}, [], ["tank", "bruiser"]),
    # Support
    7211301: ({"skillAmp": .5, "attackPower": .5, "maxHp": .3}, ["cc_enhance", "burst_amp"], ["burst"]),
    7200201: ({"skillAmp": .4, "cooldownReduction": .6, "moveSpeed": .5}, ["cooldown_cap"], ["cdr"]),
    7200301: ({"maxHp": .6, "hpRegenRatio": .6}, ["shield_boost", "sustain_drain"], ["sustained", "tank"]),
    7200501: ({"maxHp": .8, "defense": .5, "cooldownReduction": .4}, ["shield_boost"], ["tank", "cdr"]),
    7211001: ({"maxHp": .4, "hpRegenRatio": .5}, ["sustain_drain"], ["sustained"]),
    7210101: ({"defense": .4}, ["healing_reduction", "cc_enhance"], ["bruiser"]),
    7211401: ({"attackPower": .4, "skillAmp": .4, "defense": .3}, ["burst_amp"], ["bruiser"]),
    7200101: ({"hpRegenRatio": .7, "maxHp": .4}, ["shield_boost", "sustain_drain"], ["sustained", "tank"]),
    7210401: ({"moveSpeed": .1}, [], []),
    7211101: ({"moveSpeed": .1}, [], []),
    7210801: ({"moveSpeed": .1}, [], []),
    7110801: ({"moveSpeed": .3}, [], []),
}

# --------------------------------------------------------------------------------------------------------------
# Characters knowledge base
# skill row = (baseDamage[], ampCoeff, adCoeff, maxHpCoeff, asSynergy, cooldown[], cc, shieldOrHeal, aaResetOrBuff, hits, tags[])
# NOTE: the official data tables expose only tooltips (no numbers); coefficients below model
# individual casts (standard forms, not every possible recast). See SPEC.md.
# --------------------------------------------------------------------------------------------------------------
# Weapon class base speed, added to the character contribution in DAK.GG's character table.
WEAPON_ATTACK_SPEED = {
    "Axe": .485, "TwoHandSword": .56, "DualSword": .43, "OneHandSword": .58,
    "Glove": .63, "Tonfa": .50, "Bat": .56, "Arcana": .555,
    "Pistol": .505, "AssaultRifle": .55, "SniperRifle": .43,
}
Z3 = [0, 0, 0]
Z5 = [0] * 5
# Keep target HP, bonus AD and non-damaging effects separate from damage scaling.
SKILL_DETAILS = {
    (55, "P"): dict(protection=dict(maxHpByRank=[.01, .02, .03], skillAmp=.18)),
    (55, "W"): dict(targetMaxHpCoeff=.03),
    (55, "R"): dict(protection=dict(base=[100, 150, 200], skillAmp=.55, missingHp=.25)),
    (2, "P"): dict(protection=dict(base=[50, 85, 120], attackPower=.5, skillAmp=.35)),
    (2, "Q"): dict(basicAttackCoeff=1.1),
    (2, "W"): dict(skillAmpByRank=[.30, .35, .40, .45, .50]),
    (7, "P"): dict(protection=dict(maxHpByRank=[.06, .09, .12])),
    (7, "Q"): dict(bonusAdOnly=True),
    (7, "E"): dict(bonusAdOnly=True, targetCurrentHpByRank=[.05, .08, .11, .14, .17]),
    (7, "R"): dict(bonusAdOnly=True),
    (22, "Q"): dict(bonusAdOnly=True),
    (22, "W"): dict(protection=dict(missingHp=.11)),
    (22, "R"): dict(targetMaxHpCoeff=.02),
    (1, "Q"): dict(targetCurrentHpByRank=[.06] * 5),
    (1, "W"): dict(attackPowerByRank=[.2, .3, .4, .5, .6]),
    (42, "P"): dict(targetMaxHpCoeff=.08),
    (42, "Q"): dict(targetMaxHpCoeff=.10),
    (42, "W"): dict(protection=dict(maxHpByRank=[.04] * 5)),
    (42, "E"): dict(protection=dict(base=[25, 35, 45, 55, 65], skillAmp=.30)),
    (42, "R"): dict(targetMaxHpCoeff=.11, protection=dict(base=[70, 110, 150], skillAmp=.35, missingHp=.08)),
    (64, "P"): dict(protection=dict(base=[40, 75, 110], skillAmp=.30)),
}
CHAR_KB: dict[int, dict[str, Any]] = {
    55: dict(  # Estelle
        roleKo="탱커 / 브루저", weaponTypes=["Axe"], defaultWeapon="Axe", rangeType="melee",
        combat=dict(baseAaWeight=0.35, baseSkillWeight=0.75, baseTankWeight=0.8, mobilityScore=0.45),
        skills={
            "P": (Z3, 0, 0, 0, 0, Z3, False, True, False, 1, ["tank", "utility"]),
            "Q": ([50, 80, 110, 140, 170], .4, 0, .05, .3, [7] * 5, True, False, True, 1, ["burst", "cc", "on_hit"]),
            "W": ([20, 50, 80, 110, 140], .55, 0, 0, 0, [7, 6.5, 6, 5.5, 5], True, False, False, 1, ["cc", "burst"]),
            "E": ([60, 85, 110, 135, 160], .7, 0, .1, 0, [16, 15, 14, 13, 12], True, False, False, 1, ["cc", "tank"]),
            "R": ([70, 150, 230], .4, 0, .1, 0, [80, 70, 60], True, True, False, 1, ["burst", "cc", "utility"]),
        },
        archetypes=[
            dict(archetypeId="hp_amp_bruiser", labelKo="체력+스증 브루저", taglineKo="최대 체력과 스킬 증폭을 함께 쌓아 오래 버티며 진압·방패로 교전을 주도합니다.", isMetaDefault=True,
                 statWeightOverrides={"maxHp": 1, "skillAmp": 1, "defense": 0.4, "cooldownReduction": 0.55, "attackSpeedRatio": 0.1},
                 passiveTagBoosts={"corruption": 1.5, "on_hit": 1.15, "cc_enhance": 1.2}),
            dict(archetypeId="full_skill_amp", labelKo="풀스증 누킹 에스텔", taglineKo="체력을 포기하고 스킬 증폭과 쿨감에 몰아 R·Q 연계로 순간 폭딜을 노립니다.",
                 statWeightOverrides={"skillAmp": 1, "skillAmpRatio": 1, "cooldownReduction": 0.55, "penetrationDefenseRatio": 1},
                 passiveTagBoosts={"burst_amp": 1.4, "curse": 1.2, "corruption": 1.1, "cooldown_cap": 1.0}),
            dict(archetypeId="as_skill_amp", labelKo="공속스증 지속딜 에스텔", taglineKo="공격 속도와 스킬 증폭으로 강화 평타를 연속 적중시키는 지속딜 빌드입니다.",
                 statWeightOverrides={"attackSpeedRatio": 1, "skillAmp": 0.95, "maxHp": 0.15, "lifeSteal": 0.4},
                 passiveTagBoosts={"on_hit": 1.4, "fervor": 1.3, "intent": 1.2, "sustain_drain": 0.9}),
            dict(archetypeId="cdr_utility", labelKo="쿨감 극대화 유틸", taglineKo="쿨다운 감소를 최대치까지 올려 방패·헬기 호출을 끊임없이 돌리는 팀 지원형입니다.",
                 statWeightOverrides={"cooldownReduction": 1.6, "maxHp": 1.0, "skillAmp": 0.9, "defense": 0.8, "tenacity": 0.5, "hpRegenRatio": 0.4},
                 passiveTagBoosts={"cooldown_cap": 1.6, "shield_boost": 1.2, "cc_enhance": 1.1}),
        ]),
    2: dict(  # Aya
        roleKo="원거리 딜러 / 포킹", weaponTypes=["Pistol", "AssaultRifle", "SniperRifle"], defaultWeapon="AssaultRifle", rangeType="ranged",
        combat=dict(baseAaWeight=0.6, baseSkillWeight=0.6, baseTankWeight=0.2, mobilityScore=0.55),
        skills={
            "P": (Z3, 0, 0, 0, 0, [25] * 3, False, True, False, 1, ["shield"]),
            "Q": ([40, 70, 100, 130, 160], .65, .3, 0, .2, [10, 9, 8, 7, 6], False, False, True, 1, ["burst", "on_hit"]),
            "W": ([30, 40, 50, 60, 70], .5, .55, 0, .5, [10, 9, 8, 7, 6], False, False, False, 6, ["sustained"]),
            "E": (Z5, 0, 0, 0, 0, [15, 14, 13, 12, 11], False, False, False, 1, ["utility"]),
            "R": ([120, 240, 360], .95, .2, 0, 0, [80, 65, 50], True, False, False, 1, ["burst", "cc"]),
        },
        archetypes=[
            dict(archetypeId="crit_aa", labelKo="치명타 돌격소총 포커", taglineKo="치명타와 공격 속도로 안정적인 원거리 지속딜을 넣습니다.", isMetaDefault=True,
                 statWeightOverrides={"attackPower": 1.3, "criticalStrikeChance": 1.2, "attackSpeedRatio": 1.1, "penetrationDefenseRatio": 0.6},
                 passiveTagBoosts={"on_hit": 1.2, "fervor": 1.1}),
            dict(archetypeId="full_skill_amp", labelKo="스증 저격 누커", taglineKo="스킬 증폭과 쿨감으로 Q·W 포킹과 R로 폭딜을 노립니다.",
                 statWeightOverrides={"skillAmp": 1.4, "cooldownReduction": 1.1, "penetrationDefenseRatio": 0.8, "attackPower": 0.4},
                 passiveTagBoosts={"burst_amp": 1.3, "curse": 1.1}),
        ]),
    7: dict(  # Hyunwoo
        roleKo="브루저 / 돌격", weaponTypes=["Glove", "Tonfa"], defaultWeapon="Glove", rangeType="melee",
        combat=dict(baseAaWeight=0.5, baseSkillWeight=0.7, baseTankWeight=0.6, mobilityScore=0.7),
        skills={
            "P": ([40, 70, 100], .45, .7, 0, .25, Z3, False, True, False, 1, ["bruiser", "sustain"]),
            "Q": ([90, 130, 170, 210, 250], .85, .9, 0, 0, [7, 6.5, 6, 5.5, 5], False, False, False, 1, ["burst"]),
            "W": (Z5, 0, 0, 0, 0, [15, 14, 13, 12, 11], False, False, False, 1, ["utility", "tank"]),
            "E": (Z5, .55, .7, 0, 0, [14, 13, 12, 11, 10], True, False, False, 1, ["cc"]),
            "R": ([300, 420, 540], 2.25, 1.5, 0, 0, [60, 55, 50], True, False, False, 1, ["burst", "cc"]),
        },
        archetypes=[
            dict(archetypeId="hp_amp_bruiser", labelKo="스증 브루저 현우", taglineKo="스킬 증폭과 체력을 함께 올려 핵펀치로 교전을 끝냅니다.", isMetaDefault=True,
                 statWeightOverrides={"skillAmp": 1.3, "maxHp": 0.9, "cooldownReduction": 1.0, "defense": 0.6},
                 passiveTagBoosts={"cc_enhance": 1.2, "burst_amp": 1.1}),
            dict(archetypeId="full_skill_amp", labelKo="풀스증 암살 현우", taglineKo="체력을 줄이고 스증과 쿨감에 몰아 한 방 콤보를 노립니다.",
                 statWeightOverrides={"skillAmp": 1.7, "skillAmpRatio": 1.2, "cooldownReduction": 1.2, "maxHp": 0.3},
                 passiveTagBoosts={"burst_amp": 1.4, "curse": 1.1}),
        ]),
    58: dict(  # Haze
        roleKo="원거리 딜러 / 폭딜", weaponTypes=["AssaultRifle"], defaultWeapon="AssaultRifle", rangeType="ranged",
        combat=dict(baseAaWeight=0.4, baseSkillWeight=0.8, baseTankWeight=0.2, mobilityScore=0.4),
        skills={
            "P": ([60, 90, 120], .6, 0, 0, 0, Z3, False, False, True, 1, ["on_hit"]),
            "Q": ([80, 115, 150, 185, 220], .9, 0, 0, 0, [2.5] * 5, False, False, False, 1, ["burst"]),
            "W": ([80, 120, 160, 200, 240], .75, 0, 0, 0, [15, 14, 13, 12, 11], True, False, False, 1, ["cc", "burst"]),
            "E": ([8, 11, 14, 17, 20], .04, 0, 0, 0, [12, 11.5, 11, 10.5, 10], False, False, False, 8, ["sustained", "on_hit"]),
            "R": ([30, 60, 90], .3, 0, 0, 0, [30, 26, 22], True, False, False, 1, ["burst", "cc"]),
        },
        archetypes=[
            dict(archetypeId="full_skill_amp", labelKo="풀스증 포격 헤이즈", taglineKo="스킬 증폭으로 유탄·로켓 폭딜을 극대화합니다.", isMetaDefault=True,
                 statWeightOverrides={"skillAmp": 1.5, "cooldownReduction": 1.1, "penetrationDefenseRatio": 0.7, "attackSpeedRatio": 0.4},
                 passiveTagBoosts={"burst_amp": 1.3, "curse": 1.1, "cooldown_cap": 1.0}),
            dict(archetypeId="as_skill_amp", labelKo="공속스증 연사 헤이즈", taglineKo="공격 속도와 스증으로 기관단총 연사 지속딜을 노립니다.",
                 statWeightOverrides={"attackSpeedRatio": 1.4, "skillAmp": 1.2, "criticalStrikeChance": 0.3},
                 passiveTagBoosts={"on_hit": 1.3, "fervor": 1.2, "intent": 1.1}),
        ]),
    22: dict(  # Luke
        roleKo="브루저 / 지속딜", weaponTypes=["Bat"], defaultWeapon="Bat", rangeType="melee",
        combat=dict(baseAaWeight=0.55, baseSkillWeight=0.55, baseTankWeight=0.55, mobilityScore=0.5),
        skills={
            "P": (Z3, 0, 0, 0, 0, Z3, False, True, True, 1, ["sustained"]),
            "Q": ([40, 60, 80, 100, 120], 0, .8, 0, 0, [15, 13, 11, 9, 7], False, False, False, 1, ["burst"]),
            "W": ([50, 80, 110, 140, 170], 0, .85, 0, 0, [10] * 5, False, True, False, 1, ["sustain"]),
            "E": ([50, 75, 100, 125, 150], 0, .55, 0, 0, [14, 13, 12, 11, 10], True, False, False, 1, ["cc", "burst"]),
            "R": ([20, 45, 70], 0, .18, 0, 0, [80, 70, 60], True, False, False, 1, ["sustained"]),
        },
        archetypes=[
            dict(archetypeId="sustain_fighter", labelKo="공격력 브루저 루크", taglineKo="공격력과 체력으로 표식 지속딜을 누적시키는 정석 빌드입니다.", isMetaDefault=True,
                 statWeightOverrides={"attackPower": 1.3, "maxHp": 0.8, "cooldownReduction": 0.9, "attackSpeedRatio": 0.7},
                 passiveTagBoosts={"on_hit": 1.1, "healing_reduction": 1.1}),
            dict(archetypeId="crit_aa", labelKo="치명 공속 루크", taglineKo="치명타와 공격 속도로 평타 지속딜을 극대화합니다.",
                 statWeightOverrides={"attackPower": 1.2, "criticalStrikeChance": 1.1, "attackSpeedRatio": 1.2, "lifeSteal": 0.5},
                 passiveTagBoosts={"fervor": 1.2, "on_hit": 1.2}),
        ]),
    1: dict(  # Jackie
        roleKo="브루저 / 암살자", weaponTypes=["Axe", "TwoHandSword", "OneHandSword", "DualSword"], defaultWeapon="Axe", rangeType="melee",
        combat=dict(baseAaWeight=0.7, baseSkillWeight=0.5, baseTankWeight=0.5, mobilityScore=0.6),
        skills={
            "P": ([10, 20, 30], 0, .2, 0, .3, Z3, False, True, False, 1, ["sustained", "sustain"]),
            "Q": ([30, 50, 70, 90, 110], 0, .4, 0, 0, [12, 11, 10, 9, 8], False, True, False, 2, ["burst", "sustain"]),
            "W": ([10, 20, 30, 40, 50], 0, .6, 0, .3, [6] * 5, True, False, True, 1, ["cc", "on_hit"]),
            "E": ([50, 90, 130, 170, 210], 0, .8, 0, 0, [16, 15, 14, 13, 12], False, False, False, 1, ["burst"]),
            "R": ([50, 125, 200], 0, .4, 0, 0, [70, 65, 60], False, True, True, 1, ["burst", "sustain"]),
        },
        archetypes=[
            dict(archetypeId="crit_aa", labelKo="치명 공속 재키", taglineKo="공격력·공속으로 출혈을 최대치까지 몰아 지속딜을 넣습니다.", isMetaDefault=True,
                 statWeightOverrides={"attackPower": 1.3, "attackSpeedRatio": 1.2, "criticalStrikeChance": 0.9, "lifeSteal": 0.6},
                 passiveTagBoosts={"fervor": 1.2, "on_hit": 1.1, "sustain_drain": 1.0}),
            dict(archetypeId="sustain_fighter", labelKo="체력 브루저 재키", taglineKo="체력과 쿨감으로 오래 버티며 전기톱 살인마를 유지합니다.",
                 statWeightOverrides={"attackPower": 1.0, "maxHp": 1.0, "cooldownReduction": 0.9, "defense": 0.7},
                 passiveTagBoosts={"healing_reduction": 1.1, "sustain_drain": 1.1}),
        ]),
    42: dict(  # Bianca
        roleKo="마법사 / 흡혈 누커", weaponTypes=["Arcana"], defaultWeapon="Arcana", rangeType="ranged",
        combat=dict(baseAaWeight=0.15, baseSkillWeight=0.95, baseTankWeight=0.25, mobilityScore=0.35),
        skills={
            "P": ([30, 70, 110], .4, 0, 0, 0, [9, 7, 5], True, False, False, 1, ["on_hit"]),
            "Q": ([50, 120, 190, 260, 330], 1, 0, 0, 0, [10, 9, 8, 7, 6], True, False, False, 1, ["burst", "cc"]),
            "W": (Z5, 0, 0, 0, 0, [14, 13, 12, 11, 10], False, True, False, 1, ["sustain"]),
            "E": ([60, 110, 160, 210, 260], 1.2, 0, 0, 0, [12, 11, 10, 9, 8], False, True, False, 1, ["burst", "sustain"]),
            "R": ([50, 100, 150], .4, 0, 0, 0, [80, 70, 60], True, True, False, 1, ["burst", "cc"]),
        },
        archetypes=[
            dict(archetypeId="full_skill_amp", labelKo="풀스증 누커 비앙카", taglineKo="스킬 증폭과 쿨감에 몰아 선혈의 투창으로 순간 폭딜을 노립니다.", isMetaDefault=True,
                 statWeightOverrides={"skillAmp": 1.6, "cooldownReduction": 1.2, "penetrationDefenseRatio": 0.8, "maxHp": 0.5},
                 passiveTagBoosts={"burst_amp": 1.3, "curse": 1.2, "corruption": 1.1}),
            dict(archetypeId="sustain_fighter", labelKo="흡혈 지속딜 비앙카", taglineKo="체력과 흡혈을 챙겨 지속 교전에서 버티며 딜을 넣습니다.",
                 statWeightOverrides={"skillAmp": 1.1, "maxHp": 0.9, "lifeSteal": 0.8, "cooldownReduction": 0.9},
                 passiveTagBoosts={"sustain_drain": 1.3, "corruption": 1.1}),
        ]),
    64: dict(  # Vanya
        roleKo="마법사 / 브루저", weaponTypes=["Arcana"], defaultWeapon="Arcana", rangeType="ranged",
        combat=dict(baseAaWeight=0.2, baseSkillWeight=0.85, baseTankWeight=0.45, mobilityScore=0.5),
        skills={
            "P": ([20, 50, 80], .45, 0, 0, 0, [8, 6.5, 6], False, True, False, 1, ["shield", "on_hit"]),
            "Q": ([50, 75, 100, 125, 150], .6, 0, 0, 0, [11, 10, 9, 8, 7], False, False, False, 2, ["burst"]),
            "W": ([20, 24, 28, 32, 36], .16, 0, 0, 0, [6] * 5, False, False, False, 5, ["sustained"]),
            "E": ([80, 110, 140, 170, 200], .8, 0, 0, 0, [16, 15, 14, 13, 12], True, False, False, 1, ["cc"]),
            "R": ([70, 140, 210], .35, 0, 0, 0, [80, 70, 60], True, False, False, 1, ["cc", "utility"]),
        },
        archetypes=[
            dict(archetypeId="hp_amp_bruiser", labelKo="체력 스증 바냐", taglineKo="스증과 체력을 같이 챙겨 꿈결 가루로 교전의 변수를 만듭니다.", isMetaDefault=True,
                 statWeightOverrides={"skillAmp": 1.3, "maxHp": 0.9, "cooldownReduction": 1.1, "defense": 0.6},
                 passiveTagBoosts={"cc_enhance": 1.2, "shield_boost": 1.0}),
            dict(archetypeId="full_skill_amp", labelKo="풀스증 누킹 바냐", taglineKo="체력을 줄이고 스증·쿨감으로 스킬 연계 폭딜을 노립니다.",
                 statWeightOverrides={"skillAmp": 1.6, "cooldownReduction": 1.2, "penetrationDefenseRatio": 0.7, "maxHp": 0.4},
                 passiveTagBoosts={"burst_amp": 1.3, "curse": 1.1}),
        ]),
}

CHAR_ROLE_FALLBACK_TAGS = ["utility"]
SKILL_KEYS = ["P", "Q", "W", "E", "R"]
EN_KEY_OVERRIDE: dict[int, str] = {}  # raw key is already the CDN english name (e.g. "Estelle")

# Character balance deltas (real, from official notes)
CHAR_NOTES = {
    "13.3": {
        64: ("buff", "기본 방어력 52 → 54, 꿈결 가루(R) 수면 지속 시간 1.5초 → 2초"),
        1: ("buff", "전기톱 살인마(R) 공격 속도 증가 20/25/30% → 20/30/40%"),
    },
    "13.2": {
        22: ("buff", "애프터 서비스(R) 표식 피해량 공격력 계수 15% → 18%"),
        42: ("buff", "아르카나 무기 숙련도 레벨 당 스킬 증폭 4.4% → 4.5%"),
    },
}

# --------------------------------------------------------------------------------------------------------------
# Patch notes (real, from the official notes).  Characters not part of the 8-character dataset are included for
# completeness of the notes feed (no targetCode).
# --------------------------------------------------------------------------------------------------------------
PATCH_NOTES: dict[str, list[dict[str, Any]]] = {
    "13.3": [
        dict(category="character", targetNameKo="바냐", targetCode=64, changeType="buff", details=["기본 방어력 52 → 54", "꿈결 가루(R) 수면 지속 시간 1.5초 → 2초"]),
        dict(category="character", targetNameKo="재키", targetCode=1, changeType="buff", details=["전기톱 살인마(R) 공격 속도 증가 20/25/30% → 20/30/40%"]),
        dict(category="character", targetNameKo="나딘", changeType="buff", details=["늑대 맹습(R) 추가 공격력 계수 75% → 85%"]),
        dict(category="character", targetNameKo="메이사", changeType="nerf", details=["플로우 컨트롤(P) 중첩 당 공격 속도 증가 8/9/10% → 4/6/8%", "퍼펙트 텐(R) 1타 공격력 계수 30% → 25%", "퍼펙트 텐(R) 2타 공격력 계수 120% → 110%"]),
        dict(category="character", targetNameKo="마커스", changeType="buff", details=["전투 교범(Q) 체력 회복량 입힌 피해량의 120% → 130%", "전사의 돌격(E) 공격력 계수 70% → 85%"]),
        dict(category="character", targetNameKo="칼라", changeType="nerf", details=["관통 작살(Q) 피해량 공격력의 120/130/140/150/160% → 123/131/139/147/155%"]),
        dict(category="character", targetNameKo="코렐라인", changeType="buff", details=["단죄의 섬광(Q) 쿨다운 8/7/6/5/4초 → 7.5/6.5/5.5/4.5/3.5초", "단죄의 섬광(Q) 거울 강화 시 투사체 속도 15m/s → 16m/s", "죄의 굴레(E) 사거리 8m → 8.5m"]),
        dict(category="character", targetNameKo="에스텔", targetCode=55, changeType="buff", details=["코발트 프로토콜 모드 보정: 도끼 사용 시 받는 피해량 100% → 97% (루미아 섬 수치 변경 없음)"]),
        dict(category="trait", targetNameKo="들개 탈", targetCode=7011401, changeType="buff", details=["모든 피해 흡혈 증가 1% → 2%"]),
        dict(category="trait", targetNameKo="상처 악화", targetCode=7010701, changeType="buff", details=["쿨다운 10초 → 9초"]),
        dict(category="weapon", targetNameKo="트윈보우", changeType="nerf", details=["공격력 65 → 63"]),
        dict(category="armor", targetNameKo="고스트", targetCode=202510, changeType="adjust", details=["포착 표식 제거 피해량 20(+공격력의 25%) → 10(+공격력의 20%)", "포착 이동 속도 증가 8% → 10%"]),
        dict(category="armor", targetNameKo="슈팅스타 자켓", targetCode=202513, changeType="nerf", details=["자상 피해량 10(+추가 공격력의 10%) → 5(+추가 공격력의 8%)"]),
        dict(category="armor", targetNameKo="제너레이터", targetCode=202532, changeType="buff", details=["스킬 증폭 +100 → +105"]),
        dict(category="armor", targetNameKo="버건디 47", targetCode=202504, changeType="buff", details=["방어력 18 → 20"]),
        dict(category="armor", targetNameKo="커맨더 헤드셋", targetCode=201522, changeType="buff", details=["타겟팅 포드 쿨다운 13초 → 10초"]),
        dict(category="armor", targetNameKo="기사의 신조", targetCode=203406, changeType="buff", details=["공격력 22 → 23"]),
        dict(category="armor", targetNameKo="별 조각", targetCode=705619, changeType="buff", details=["최대 체력 230 → 250"]),
        dict(category="armor", targetNameKo="샤를마뉴의 방패", targetCode=203508, changeType="buff", details=["최대 체력 200 → 220"]),
        dict(category="armor", targetNameKo="오르비스", targetCode=205504, changeType="buff", details=["마력 씨앗 최대 중첩 수 20 → 25", "마력 씨앗 중첩 획득 쿨다운 15초 → 12초", "[마력] 중첩 획득량 3 → 4"]),
        dict(category="armor", targetNameKo="해적의 증표", targetCode=205306, changeType="buff", details=["금화 주머니 공격력 증가량 획득한 크레딧 15 당 1 → 10 당 1"]),
        dict(category="armor", targetNameKo="미라지 워커", targetCode=204508, changeType="nerf", details=["공격력 25 → 24"]),
        dict(category="system", targetNameKo="징벌 (아이템 스킬)", changeType="nerf", details=["피해량 40(+추가 공격력의 50%)(+캐릭터 레벨*5) → 20(+추가 공격력의 50%)(+캐릭터 레벨*3)", "보호막량 공격력 계수 55% → 60%", "적용 아이템: 맨티스 톤파, 이퀄리브리엄, 칼날 톤파-진홍"]),
    ],
    "13.2": [
        dict(category="character", targetNameKo="루크", targetCode=22, changeType="buff", details=["애프터 서비스(R) 표식 피해량 공격력 계수 15% → 18%"]),
        dict(category="character", targetNameKo="비앙카", targetCode=42, changeType="buff", details=["아르카나 무기 숙련도 레벨 당 스킬 증폭 4.4% → 4.5%"]),
        dict(category="character", targetNameKo="현우", targetCode=7, changeType="adjust", details=["코발트 프로토콜 모드 보정: 글러브 입히는 피해량 102% → 100%", "코발트 프로토콜 모드 보정: 톤파 받는 피해량 98% → 100%"]),
        dict(category="character", targetNameKo="메이사", changeType="new", details=["신규 실험체 - 활을 사용하는 메이사가 루미아 섬에 등장합니다."]),
        dict(category="trait", targetNameKo="스텔라 차지", targetCode=7300101, changeType="buff", details=["적 실험체 및 소환수 공격 시 추가 피해량 32~70 → 33~90"]),
        dict(category="trait", targetNameKo="경계심", targetCode=7111101, changeType="buff", details=["피해 감소 5(+레벨*0.5)% → 6(+레벨*0.5)%"]),
        dict(category="trait", targetNameKo="담금질", targetCode=7111201, changeType="nerf", details=["2일차 낮 이후 80초마다 방어력 1 증가 → 90초마다 방어력 1 증가"]),
        dict(category="trait", targetNameKo="캠핑 가이드", targetCode=7110801, changeType="buff", details=["매일 밤마다 가젯 에너지 추가 획득량 10 → 15"]),
        dict(category="armor", targetNameKo="고스트", targetCode=202510, changeType="nerf", details=["포착 표식 제거 피해량 40 → 20"]),
        dict(category="armor", targetNameKo="슈팅스타 자켓", targetCode=202513, changeType="nerf", details=["방어 관통 12 → 10"]),
        dict(category="armor", targetNameKo="쿼드 아이", targetCode=201518, changeType="nerf", details=["공격력 25 → 24"]),
        dict(category="system", targetNameKo="실험 과제 종료", changeType="adjust", details=["실험 과제 시스템이 종료되고 루미의 맞춤 지급품이 제거됩니다."]),
    ],
}

_RANK_LEN = {"P": 3, "Q": 5, "W": 5, "E": 5, "R": 3}


def _strip_trail(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


# --------------------------------------------------------------------------------------------------------------
# Builders
# --------------------------------------------------------------------------------------------------------------
def _item_icon(code: int) -> str:
    return f"{ASSET_BASE_URL}/ItemIcon_{code}.png"


def build_items(version: str) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for raw in RAW_ITEMS:
        code = raw["code"]
        stats = dict(raw["stats"])
        if (401401 in raw["materialCodes"]) != (raw["grade"] == "Mythic"):
            raise ValueError(f"VF/grade mismatch for {code}")
        if "adaptiveForce" in stats and stats["adaptiveForce"] <= 0:
            raise ValueError(f"Invalid adaptiveForce for {code}")
        subs: list[tuple[str, str]] = []
        change: str | None = None
        summary: str | None = None
        delta = ITEM_DELTAS_133.get(code)
        if version == "13.2":
            if delta:
                stats.update(delta["stats_old"])
                subs = delta["subs"]
            if code in ITEM_CHANGES_132:
                change, summary = ITEM_CHANGES_132[code]
        elif version == "13.3" and delta:
            change, summary = delta["change"], delta["summary"]
        item: dict[str, Any] = {
            "code": code,
            "nameKo": raw["nameKo"],
            "nameEn": raw["nameEn"],
            "slot": raw["slot"],
            "grade": raw["grade"],
            "materialCodes": list(raw["materialCodes"]),
            "iconUrl": _item_icon(code),
            "stats": {k: v for k, v in sorted(stats.items())},
            "passives": _build_passives(raw, subs),
            "patchChange": change,
        }
        if raw.get("uniqueStats"):
            item["uniqueStats"] = list(raw["uniqueStats"])
        if raw["slot"] == "Weapon":
            item["weaponType"] = raw["weaponType"]
        if summary:
            item["patchSummaryKo"] = summary
        items.append(item)
    return items


def build_traits(version: str) -> list[dict[str, Any]]:
    """Traits; descriptions carry the version-specific numeric value of traits touched by the 13.2 / 13.3 notes."""
    out = []
    for t in RAW_TRAITS:
        aff, syn, tags = TRAIT_KB[t["code"]]
        desc = _strip_trail(t["desc"]).replace("?", "N")
        change = None
        own = TRAIT_NOTES.get(version, {}).get(t["code"])
        later = TRAIT_NOTES["13.3"].get(t["code"]) if version == "13.2" else None
        if own:
            change, label, new_v, _old, _s = own
            desc = f"{desc} [{version} 기준 {label.format(v=new_v)}]"
        elif later:
            _c, label, _new, old_v, _s = later
            desc = f"{desc} [13.2 기준 {label.format(v=old_v)}]"
        out.append({
            "code": t["code"],
            "iconCode": t["iconCode"],
            "nameKo": t["nameKo"],
            "group": t["group"],
            "groupKo": TRAIT_GROUP_KO[t["group"]],
            "tier": t["tier"],
            "iconUrl": f"{ASSET_BASE_URL}/TraitSkillIcon_{t['iconCode']}.png",
            "descriptionKo": desc,
            "statAffinities": dict(aff),
            "passiveSynergies": list(syn),
            "playstyleTags": list(tags),
            "patchChange": change,
        })
    return out


def build_characters(version: str) -> list[dict[str, Any]]:
    chars = []
    for code, raw in RAW_CHARACTERS.items():
        kb = CHAR_KB[code]
        key = raw["key"]
        base_def = raw["defense"]
        skills = []
        for sk in SKILL_KEYS:
            rs = raw["skills"]["T" if sk == "P" else sk]
            base, amp, ad, hp, asyn, cd, cc, shield, reset, hits, tags = kb["skills"][sk]
            desc = _strip_trail(rs["desc"])
            skills.append({
                "key": sk,
                "nameKo": rs["name"],
                "iconUrl": f"{ASSET_BASE_URL}/SkillIcon_{rs['icon']}.png",
                "descriptionKo": desc,
                "baseDamage": list(base),
                "skillAmpCoeff": amp,
                "attackPowerCoeff": ad,
                "maxHpCoeff": hp,
                "attackSpeedSynergy": asyn,
                "cooldown": list(cd),
                "hasCc": cc,
                "hasShieldOrHeal": shield,
                "isAutoAttackResetOrBuff": reset,
                "hitCount": hits,
                "tags": list(tags),
                **copy.deepcopy(SKILL_DETAILS.get((code, sk), {})),
            })
        # version dependent numbers
        if code == 64:  # Vanya
            r = skills[4]
            if version == "13.2":
                base_def = 52
                r["descriptionKo"] += " (13.2 기준 수면 지속 시간 1.5초)"
            else:
                r["descriptionKo"] += " (13.3 기준 수면 지속 시간 2초)"
        if code == 1:  # Jackie
            r = skills[4]
            r["attackSpeedBuff"] = [.2, .25, .3] if version == "13.2" else [.2, .3, .4]
            r["descriptionKo"] += " (공격 속도 증가 " + ("20/25/30%" if version == "13.2" else "20/30/40%") + ")"
        note = CHAR_NOTES.get(version, {}).get(code)
        ch: dict[str, Any] = {
            "code": code,
            "nameKo": raw["nameKo"],
            "nameEn": key,
            "roleKo": kb["roleKo"],
            "weaponTypes": list(kb["weaponTypes"]),
            "defaultWeapon": kb["defaultWeapon"],
            "weaponAttackSpeed": {w: WEAPON_ATTACK_SPEED[w] for w in kb["weaponTypes"]},
            "rangeType": kb["rangeType"],
            "portraitUrl": f"{ASSET_BASE_URL}/CharCommunity_{key}_S000.png",
            "profileUrl": f"{ASSET_BASE_URL}/CharProfile_{key}_S000.png",
            "lobbyUrl": f"{ASSET_BASE_URL}/CharLobby_{key}_S000.png",
            "baseStats": {
                "maxHp": raw["maxHp"], "hpPerLevel": raw["hpPerLevel"],
                "attackPower": raw["attackPower"], "attackPowerPerLevel": raw["attackPowerPerLevel"],
                "defense": base_def, "defensePerLevel": raw["defensePerLevel"],
                "attackSpeed": raw["attackSpeed"], "moveSpeed": raw["moveSpeed"],
            },
            "combatProfile": dict(kb["combat"]),
            "skills": skills,
            "recommendedArchetypes": copy.deepcopy(kb["archetypes"]),
            "patchChange": note[0] if note else None,
        }
        if note:
            ch["patchSummaryKo"] = note[1]
        chars.append(ch)
    order = {55: 0, 2: 1, 7: 2, 58: 3, 22: 4, 1: 5, 42: 6, 64: 7}
    chars.sort(key=lambda c: order[c["code"]])
    return chars


def build_seed_snapshot(version: str, generated_at: str | None = None) -> dict[str, Any]:
    """Deterministic PatchSnapshot dict (SPEC section 4) for a seeded patch version."""
    if version not in PATCH_META:
        raise ValueError(f"unknown seed patch {version!r}; available: {SEED_VERSIONS}")
    meta = PATCH_META[version]
    snap: dict[str, Any] = {
        "patchVersion": version,
        "releaseDate": meta["releaseDate"],
        "sourceTitle": meta["sourceTitle"],
        "sourceUrl": meta["sourceUrl"],
        "generatedAt": generated_at or f"{meta['releaseDate']}T00:00:00Z",
        "assetBaseUrl": ASSET_BASE_URL,
        "dataSource": "hybrid_seed",
        "characters": build_characters(version),
        "items": build_items(version),
        "traits": build_traits(version),
        "patchNotes": copy.deepcopy(PATCH_NOTES[version]),
    }
    if meta["previous"]:
        snap["previousPatchVersion"] = meta["previous"]
    return snap
