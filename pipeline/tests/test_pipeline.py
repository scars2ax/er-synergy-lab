"""Pipeline test-suite: schema conformance (SPEC.md section 4), patch parser, generated JSON files.

Network tests (CDN HEAD checks) are skipped with ER_OFFLINE=1.
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import asset_resolver  # noqa: E402
import er_api  # noqa: E402
import patch_crawler  # noqa: E402
import seed_data  # noqa: E402
import sync_patch  # noqa: E402

DATA_DIR = HERE.parent.parent / "web" / "public" / "data"
FIXTURE = HERE / "fixtures" / "patch_13_3.html"
OFFLINE = os.environ.get("ER_OFFLINE") == "1"

SLOTS = {"Weapon", "Chest", "Head", "Arm", "Leg"}
GRADES = {"Epic", "Legend", "Mythic"}
WEAPONS = {"Axe", "Pistol", "Glove", "AssaultRifle", "Bat", "TwoHandSword", "Arcana", "Whip", "Dagger", "OneHandSword", "DualSword", "Tonfa", "SniperRifle"}
TRAIT_GROUPS = {"Havoc", "Chaos", "Fortification", "Support"}
TRAIT_GROUP_KO = {"Havoc": "파괴", "Chaos": "카오스", "Fortification": "저항", "Support": "지원"}
STAT_KEYS = {
    "attackPower", "skillAmp", "skillAmpRatio", "attackSpeedRatio", "criticalStrikeChance", "maxHp", "defense",
    "cooldownReduction", "penetrationDefense", "penetrationDefenseRatio", "moveSpeed", "lifeSteal", "hpRegenRatio",
    "tenacity", "attackRange", "adaptiveForce", "vision", "basicLifeSteal", "moveSpeedRatio",
    "criticalDamage", "healingRatio", "ultimateCdr", "tacticalCdr",
}
PASSIVE_TAGS = {
    "intent", "corruption", "curse", "swift_strides", "fervor", "healing_reduction", "thorns", "radiance", "smite",
    "cooldown_cap", "shield_boost", "cc_enhance", "on_hit", "burst_amp", "sustain_drain",
}
CHANGES = {"buff", "nerf", "adjust", "new"}
NOTE_CATS = {"character", "weapon", "armor", "trait", "system"}
SKILL_KEYS = ["P", "Q", "W", "E", "R"]
EXPECTED_CHARS = {55: "에스텔", 2: "아야", 7: "현우", 58: "헤이즈", 22: "루크", 1: "재키", 42: "비앙카", 64: "바냐"}


@pytest.fixture(scope="module", params=seed_data.SEED_VERSIONS)
def snap(request):
    return seed_data.build_seed_snapshot(request.param)


# --------------------------------------------------------------------------- schema
def check_snapshot_schema(s: dict) -> None:
    for k in ("patchVersion", "releaseDate", "sourceTitle", "sourceUrl", "generatedAt", "assetBaseUrl"):
        assert isinstance(s[k], str) and s[k], k
    assert s["dataSource"] in ("official_api", "hybrid_seed")
    base = s["assetBaseUrl"]
    for c in s["characters"]:
        assert isinstance(c["code"], int) and c["nameKo"] and c["nameEn"] and c["roleKo"]
        assert c["weaponTypes"] and set(c["weaponTypes"]) <= WEAPONS and c["defaultWeapon"] in c["weaponTypes"]
        assert c["rangeType"] in ("melee", "ranged")
        for u in ("portraitUrl", "profileUrl", "lobbyUrl"):
            assert c[u].startswith(base + "/Char")
        assert set(c["baseStats"]) == {"maxHp", "hpPerLevel", "attackPower", "attackPowerPerLevel", "defense", "defensePerLevel", "attackSpeed", "moveSpeed"}
        assert set(c["combatProfile"]) == {"baseAaWeight", "baseSkillWeight", "baseTankWeight", "mobilityScore"}
        assert all(0 <= v <= 1 for v in c["combatProfile"].values())
        assert [sk["key"] for sk in c["skills"]] == SKILL_KEYS
        for sk in c["skills"]:
            assert len(sk["baseDamage"]) == (5 if sk["key"] in "QWE" else 3)
            assert len(sk["cooldown"]) == len(sk["baseDamage"])
            assert sk["iconUrl"].startswith(base + "/SkillIcon_")
            assert 0 <= sk["attackSpeedSynergy"] <= 1 and sk["hitCount"] >= 1
            assert sk["ccType"] in ("none", "soft", "hard")
            assert sk["hasCc"] == (sk["ccType"] != "none") == ("cc" in sk["tags"])
            if sk.get("defensiveCcOnly"):
                assert sk["ccType"] == "hard"
            for f in ("skillAmpCoeff", "attackPowerCoeff", "maxHpCoeff"):
                assert sk[f] >= 0
            for f in ("hasCc", "hasShieldOrHeal", "isAutoAttackResetOrBuff"):
                assert isinstance(sk[f], bool)
            assert isinstance(sk["tags"], list) and sk["descriptionKo"]
        ids = [a["archetypeId"] for a in c["recommendedArchetypes"]]
        assert ids and len(set(ids)) == len(ids)
        assert sum(1 for a in c["recommendedArchetypes"] if a.get("isMetaDefault")) == 1
        for a in c["recommendedArchetypes"]:
            assert a["labelKo"] and a["taglineKo"]
            assert set(a.get("statWeightOverrides", {})) <= STAT_KEYS
            assert set(a.get("passiveTagBoosts", {})) <= PASSIVE_TAGS
        assert c.get("patchChange") in (None, "buff", "nerf", "adjust")
    codes = [i["code"] for i in s["items"]]
    assert len(codes) == len(set(codes))
    for i in s["items"]:
        assert i["slot"] in SLOTS and i["grade"] in GRADES and i["nameKo"] and i["nameEn"]
        assert i["iconUrl"] == f"{base}/ItemIcon_{i['code']}.png"
        if i["slot"] == "Weapon":
            assert i["weaponType"] in WEAPONS
        else:
            assert "weaponType" not in i
        assert i["stats"] and set(i["stats"]) <= STAT_KEYS
        assert all(isinstance(v, (int, float)) for v in i["stats"].values())
        assert i.get("patchChange") in (None, "buff", "nerf", "adjust", "new")
        for p in i["passives"]:
            assert set(p["tags"]) <= PASSIVE_TAGS and 1 <= p["powerValue"] <= 10
            assert p["id"] and p["nameKo"] and p["descriptionKo"]
    for t in s["traits"]:
        assert t["group"] in TRAIT_GROUPS and t["groupKo"] == TRAIT_GROUP_KO[t["group"]]
        assert t["tier"] in ("Core", "Sub1", "Sub2")
        assert t["iconUrl"] == f"{base}/TraitSkillIcon_{t['iconCode']}.png"
        assert set(t["statAffinities"]) <= STAT_KEYS and all(0 <= v <= 1 for v in t["statAffinities"].values())
        assert set(t["passiveSynergies"]) <= PASSIVE_TAGS
    for n in s["patchNotes"]:
        assert n["category"] in NOTE_CATS and n["changeType"] in CHANGES and n["targetNameKo"] and n["details"]


def test_seed_snapshot_schema(snap):
    check_snapshot_schema(snap)


def test_seed_richness(snap):
    assert {c["code"]: c["nameKo"] for c in snap["characters"]} == EXPECTED_CHARS
    assert len(snap["items"]) >= 55
    assert {i["slot"] for i in snap["items"]} == SLOTS
    assert len(snap["traits"]) >= 24
    assert {t["group"] for t in snap["traits"]} == TRAIT_GROUPS
    for g in TRAIT_GROUPS:
        assert {t["tier"] for t in snap["traits"] if t["group"] == g} == {"Core", "Sub1", "Sub2"}
    # every weapon type used by a character has weapons, and Estelle's axe pool spans all grades
    for c in snap["characters"]:
        for w in c["weaponTypes"]:
            assert any(i["slot"] == "Weapon" and i["weaponType"] == w for i in snap["items"]), (c["nameEn"], w)
    axes = [i for i in snap["items"] if i.get("weaponType") == "Axe"]
    assert {i["grade"] for i in axes} == GRADES and len(axes) >= 8
    # authentic passive tags are present
    present = {t for i in snap["items"] for p in i["passives"] for t in p["tags"]}
    assert {"intent", "corruption", "curse", "swift_strides", "fervor", "healing_reduction", "radiance", "smite"} <= present


def test_estelle_archetypes(snap):
    est = next(c for c in snap["characters"] if c["nameEn"] == "Estelle")
    assert est["code"] == 55 and est["defaultWeapon"] == "Axe" and est["weaponTypes"] == ["Axe"]
    labels = [a["labelKo"] for a in est["recommendedArchetypes"]]
    assert labels == ["체력+스증 브루저", "풀스증 누킹 에스텔", "공속스증 지속딜 에스텔", "쿨감 극대화 유틸"]
    assert est["skills"][1]["iconUrl"].endswith("SkillIcon_1055200.png")


def test_patch_to_patch_deltas():
    new, old = seed_data.build_seed_snapshot("13.3"), seed_data.build_seed_snapshot("13.2")
    assert new["previousPatchVersion"] == "13.2" and "previousPatchVersion" not in old
    assert (new["releaseDate"], old["releaseDate"]) == ("2026-12-10", "2026-11-26")
    inew = {i["code"]: i for i in new["items"]}
    iold = {i["code"]: i for i in old["items"]}
    assert set(inew) == set(iold)
    assert inew[204508]["stats"]["attackPower"] == 24 and iold[204508]["stats"]["attackPower"] == 25      # 미라지 워커 nerf
    assert inew[705619]["stats"]["maxHp"] == 250 and iold[705619]["stats"]["maxHp"] == 230               # 별 조각 buff
    assert inew[203508]["stats"]["maxHp"] == 220 and iold[203508]["stats"]["maxHp"] == 200               # 샤를마뉴의 방패 buff
    assert inew[202504]["stats"]["defense"] == 20 and iold[202504]["stats"]["defense"] == 18             # 버건디 47 buff
    assert inew[204508]["patchChange"] == "nerf" and inew[705619]["patchChange"] == "buff"
    assert "(쿨다운 10초)" in inew[201522]["passives"][0]["descriptionKo"]
    assert "(쿨다운 13초)" in iold[201522]["passives"][0]["descriptionKo"]
    changed = [c for c in inew if inew[c]["stats"] != iold[c]["stats"] or inew[c]["passives"] != iold[c]["passives"]]
    assert len(changed) >= 10
    van_new = next(c for c in new["characters"] if c["nameEn"] == "Vanya")
    van_old = next(c for c in old["characters"] if c["nameEn"] == "Vanya")
    assert (van_new["baseStats"]["defense"], van_old["baseStats"]["defense"]) == (54, 52)
    assert van_new["patchChange"] == "buff"


def test_deterministic_seed():
    assert seed_data.build_seed_snapshot("13.3") == seed_data.build_seed_snapshot("13.3")


def test_unknown_seed_version():
    with pytest.raises(ValueError):
        seed_data.build_seed_snapshot("99.9")


# --------------------------------------------------------------------------- generated JSON files
def test_generated_json_files():
    index = json.loads((DATA_DIR / "patches.json").read_text(encoding="utf-8"))
    assert set(index) == {"latest", "patches"} and index["latest"] == "13.3"
    assert [p["version"] for p in index["patches"]][:2] == ["13.3", "13.2"]
    for p in index["patches"]:
        assert set(p) == {"version", "releaseDate", "sourceTitle", "file"}
        snap = json.loads((DATA_DIR / p["file"]).read_text(encoding="utf-8"))
        assert snap["patchVersion"] == p["version"] and snap["releaseDate"] == p["releaseDate"]
        check_snapshot_schema(snap)
    latest = json.loads((DATA_DIR / "latest.json").read_text(encoding="utf-8"))
    assert latest == json.loads((DATA_DIR / "patch-13.3.json").read_text(encoding="utf-8"))


def test_seed_mode_regenerates_identical_files(tmp_path):
    assert sync_patch.run("seed", tmp_path, verify=False) == 0
    for name in ("patches.json", "latest.json", "patch-13.3.json", "patch-13.2.json"):
        assert (tmp_path / name).read_text(encoding="utf-8") == (DATA_DIR / name).read_text(encoding="utf-8"), name


# --------------------------------------------------------------------------- patch note parser
def test_classify_change():
    cc = patch_crawler.classify_change
    assert cc("1%", "2%", "모든 피해 흡혈 증가") == "buff"
    assert cc("10초", "9초", "쿨다운") == "buff"
    assert cc("65", "63", "공격력") == "nerf"
    assert cc("100%", "97%", "도끼 사용 시 받는 피해량") == "buff"
    assert cc("40/70/100", "60/90/120", "1타 피해량") == "buff"
    assert cc("8/9/10%", "4/6/8%", "중첩 당 공격 속도 증가") == "nerf"


def test_extract_changes_arrows():
    for text in ("기본 방어력 52 → 54", "기본 방어력 52 -> 54"):
        ch = patch_crawler.extract_changes(text)
        assert ch and ch["old"].endswith("52") and ch["new"].endswith("54")
    assert patch_crawler.extract_changes("일반 문장입니다") is None


def test_parse_release_date():
    assert patch_crawler.parse_release_date("2026.12.10 - 13.3 패치노트") == "2026-12-10"
    assert patch_crawler.parse_release_date("PATCH NOTES 13.3 - DECEMBER 10TH, 2026") == "2026-12-10"


@pytest.fixture(scope="module")
def parsed_fixture():
    return patch_crawler.parse_patch_html(FIXTURE.read_text(encoding="utf-8"))


def test_parse_fixture_structure(parsed_fixture):
    assert len(parsed_fixture) >= 40
    for e in parsed_fixture:
        assert e["category"] in NOTE_CATS and e["changeType"] in CHANGES and e["targetNameKo"] and e["details"]
    cats = {e["category"] for e in parsed_fixture}
    assert {"character", "armor", "weapon", "trait"} <= cats


def test_parse_fixture_known_entries(parsed_fixture):
    by = {(e["category"], e["targetNameKo"]): e for e in parsed_fixture}
    vanya = by[("character", "바냐")]
    assert vanya["changeType"] == "buff" and any("52 → 54" in d.replace("  ", " ") for d in vanya["details"])
    jackie = by[("character", "재키")]
    assert jackie["changeType"] == "buff" and any("20/30/40" in d for d in jackie["details"])
    meissa = by[("character", "메이사")]
    assert meissa["changeType"] == "nerf"
    assert by[("trait", "들개 탈")]["changeType"] == "buff"


def test_resolve_target_codes(parsed_fixture):
    snap = seed_data.build_seed_snapshot("13.3")
    entries = sync_patch.resolve_target_codes(parsed_fixture, snap)
    van = next(e for e in entries if e["category"] == "character" and e["targetNameKo"] == "바냐")
    assert van["targetCode"] == 64


# --------------------------------------------------------------------------- API client / l10n
def test_parse_l10n_text():
    d = er_api.parse_l10n_text("﻿Character/Name/55┃에스텔\r\nItem/Name/105502┃진홍빛 낫\nbad line\nItem/Desc/1┃a┃b\n")
    assert d["Character/Name/55"] == "에스텔" and d["Item/Name/105502"] == "진홍빛 낫"
    assert d["Item/Desc/1"] == "a┃b" and "bad line" not in d


def test_er_api_without_key_returns_none(monkeypatch):
    monkeypatch.delenv("ER_API_KEY", raising=False)
    monkeypatch.setattr(er_api, "_load_env", lambda: None)
    assert er_api.get_data_hash() is None
    assert er_api.get_data_table("Character") is None
    assert er_api.get_l10n() is None


# --------------------------------------------------------------------------- assets
def test_asset_url_builders():
    b = asset_resolver.asset_base_url("13.3.0")
    assert b == "https://cdn.dak.gg/assets/er/game-assets/13.3.0"
    assert asset_resolver.item_icon_url(105502, b).endswith("/ItemIcon_105502.png")
    assert asset_resolver.char_lobby_url("Estelle", b).endswith("/CharLobby_Estelle_S000.png")
    assert asset_resolver.weapon_type_icon_url("Axe", b).endswith("/Ico_Ability_Axe.png")


def test_collect_asset_urls_counts():
    snap = seed_data.build_seed_snapshot("13.3")
    urls = asset_resolver.collect_asset_urls(snap)
    assert len(urls) == len(set(urls))
    assert len(urls) >= 3 * 8 + 5 * 8 + len(snap["items"]) + len(snap["traits"])


@pytest.mark.skipif(OFFLINE, reason="network disabled")
@pytest.mark.parametrize("version", ["13.3", "13.2"])
def test_every_image_url_is_http_200(version):
    snap = json.loads((DATA_DIR / f"patch-{version}.json").read_text(encoding="utf-8"))
    res = asset_resolver.verify_assets(snap)
    assert res["total"] > 300 and res["failed"] == {}, res["failed"]

def test_lumia_recipes_and_adaptive_stats(snap):
    by_id = {i["code"]: i for i in snap["items"]}
    assert [i["code"] for i in by_id.values() if i["nameKo"] == "이단심판관"] == [202526]
    for item in by_id.values():
        materials = set(item["materialCodes"])
        assert materials and (401401 in materials) == (item["grade"] == "Mythic")
        if materials.intersection({401208, 401209, 401304, 401403}) and 401401 not in materials:
            assert item["grade"] == "Legend"
        assert not any(p["nameKo"] == "적응형 능력치" for p in item["passives"])
    assert by_id[202526]["grade"] == "Legend"
    assert by_id[202526]["stats"] == dict(defense=30, skillAmp=120, cooldownReduction=.15)
    assert by_id[202503]["stats"] == dict(defense=30, skillAmp=120, skillAmpRatio=.25)
    assert by_id[202503]["uniqueStats"] == ["skillAmpRatio"]
    assert by_id[105702]["grade"] == by_id[204413]["grade"] == "Mythic"
    assert by_id[105502]["stats"]["adaptiveForce"] == 59
    assert by_id[105502]["stats"]["attackPower"] == 50
    assert by_id[204503]["stats"]["adaptiveForce"] == 12
    assert "attackPower" not in by_id[204503]["stats"]
    assert by_id[201411]["stats"]["moveSpeedRatio"] == .03


def test_kit_triggers(snap):
    # Hard, soft and protection keys in P/Q/W/E/R order.
    expected = {
        55: ("QER", "W", "PR"), 64: ("R", "E", "PQ"), 2: ("R", "", "P"),
        7: ("ER", "Q", "P"), 58: ("W", "R", ""), 22: ("", "ER", "PW"),
        1: ("", "W", "PQR"), 42: ("Q", "PR", "PWER"),
    }
    for c in snap["characters"]:
        skills = c["skills"]
        hard, soft, protection = expected[c["code"]]
        assert "".join(s["key"] for s in skills if s["ccType"] == "hard") == hard
        assert "".join(s["key"] for s in skills if s["ccType"] == "soft") == soft
        assert "".join(s["key"] for s in skills if s["hasShieldOrHeal"]) == protection
        assert [s["key"] for s in skills if s.get("defensiveCcOnly")] == (["W"] if c["code"] == 58 else [])
        if c["code"] == 64:
            boosts = c["recommendedArchetypes"][0]["passiveTagBoosts"]
            assert "cc_enhance" not in boosts
            assert {"sustain_drain", "shield_boost", "corruption"} <= boosts.keys()


def test_scaling_profiles(snap):
    chars = {c["code"]: c["skills"] for c in snap["characters"]}
    # Max-rank damage coefficients in P,Q,W,E,R order. Shields and heals live in protection.
    expected = {
        55: ([0,0,0,0,0], [0,.4,.55,.7,.4], [0,.05,0,.1,.1], ""),
        2: ([0,.3,.55,0,.2], [0,.65,.5,0,.95], [0]*5, ""),
        7: ([.7,.9,0,.7,1.5], [.45,.85,0,.55,2.25], [0]*5, "QER"),
        58: ([0]*5, [.6,.9,.75,.04,.3], [0]*5, ""),
        22: ([0,.8,.85,.55,.18], [0]*5, [0]*5, "Q"),
        1: ([.2,.4,.6,.8,.4], [0]*5, [0]*5, ""),
        42: ([0]*5, [.4,1,0,1.2,.4], [0]*5, ""),
        64: ([0]*5, [.45,.6,.16,.8,.35], [0]*5, ""),
    }
    for code, (ad, amp, hp, bonus) in expected.items():
        assert [s["attackPowerCoeff"] for s in chars[code]] == ad
        assert [s["skillAmpCoeff"] for s in chars[code]] == amp
        assert [s["maxHpCoeff"] for s in chars[code]] == hp
        assert "".join(s["key"] for s in chars[code] if s.get("bonusAdOnly")) == bonus
    assert chars[22][4]["followUp"]["bonusAd"] == .8
    assert chars[7][3]["followUp"]["skillAmp"] == .9
    assert chars[64][4]["followUp"]["skillAmp"] == .7
    assert chars[42][4]["followUp"]["skillAmp"] == .7
    assert chars[7][0]["stacksByRank"] == [9, 8, 7]
    for c in snap["characters"]:
        assert set(c["weaponProfiles"]) == set(c["weaponTypes"])
        for p in c["weaponProfiles"].values():
            assert p["attackSpeedRatio"] > 0 and bool(p.get("skillAmpRatio")) != bool(p.get("basicAttackAmp"))
            assert len(p["skillOrder"]) == 15
            assert set(p["skillOrder"]) <= set(SKILL_KEYS)
            assert all(.20 <= rate <= 1 for rate in p["corePickRates"].values())
            assert set(p["corePickRates"]) <= {t["code"] for t in snap["traits"] if t["tier"] == "Core"}
        if c["code"] == 7:
            assert c["defaultWeapon"] == "Glove"
            assert c["recommendedArchetypes"][0]["archetypeId"] == "sustain_fighter"
            assert c["weaponProfiles"]["Glove"]["basicAttackAmp"] == .022
            assert c["weaponProfiles"]["Tonfa"]["skillAmpRatio"] == .045
    assert chars[7][2]["defenseCoeff"] == .1
    assert chars[7][2]["defenseBuff"] == [14, 21, 28, 35, 42]
    assert chars[7][4]["bonusAdOnly"] and chars[7][4]["attackPowerCoeff"] == 1.5
    assert chars[7][4]["skillAmpCoeff"] == 2.25
    assert chars[1][2]["basicAttackByWeapon"]["DualSword"] == 1.2
    assert chars[2][2]["extraHitPerAttackSpeed"] == .2 and chars[2][2]["maxHits"] == 10
    for code in (55, 58, 42, 64):
        assert all(s["attackPowerCoeff"] == 0 for s in chars[code])
    assert chars[55][1]["maxHpCoeff"] == .05
    assert chars[55][2]["maxHpCoeff"] == 0 and chars[55][2]["targetMaxHpCoeff"] == .03
    for code, index in [(2, 3), (7, 2), (22, 0), (42, 2)]:
        skill = chars[code][index]
        assert not any(skill["baseDamage"]) and not skill["attackPowerCoeff"] and not skill["skillAmpCoeff"]
    assert chars[7][1]["skillAmpCoeff"] == .85 and chars[7][1]["attackPowerCoeff"] == .90
    assert chars[7][1]["baseDamage"] == [90, 130, 170, 210, 250]
    assert chars[1][1]["attackPowerCoeff"] == .4 and chars[1][1]["targetCurrentHpByRank"] == [.06] * 5
    assert chars[1][4]["attackSpeedBuff"][-1] == (.4 if snap["patchVersion"] == "13.3" else .3)
    assert chars[55][4]["protection"]["missingHp"] == .25
    assert chars[7][1]["bonusAdOnly"] and chars[7][1]["cooldown"] == [7, 6.5, 6, 5.5, 5]
    assert chars[2][1]["skillAmpCoeff"] and chars[2][1]["attackPowerCoeff"]
    for code in (1, 22):
        assert all(s["skillAmpCoeff"] == 0 for s in chars[code])
        assert all(s["attackPowerCoeff"] > 0 for s in chars[code][1:])


def test_api_does_not_overwrite_resolved_adaptive_or_per_level_stats(monkeypatch):
    snap = seed_data.build_seed_snapshot("13.3")
    monkeypatch.setattr(er_api, "get_api_key", lambda: "test")
    monkeypatch.setattr(er_api, "get_data_table", lambda _: [
        {"code": 105502, "attackPower": 109}, {"code": 202526, "skillAmp": 30, "skillAmpByLevel": 5}])
    sync_patch.apply_open_api(snap)
    by_id = {i["code"]: i for i in snap["items"]}
    assert by_id[105502]["stats"]["attackPower"] == 50
    assert by_id[202526]["stats"]["skillAmp"] == 120


def test_importer_normalizes_tooltips():
    from import_items import parse_stats
    assert parse_stats("공격력 +50\n공격력 +59 또는 스킬 증폭 +118") == {"attackPower": 50, "adaptiveForce": 59}
    assert parse_stats("스킬 증폭 +30\n레벨 당 스킬 증폭 +5~100") == {"skillAmp": 120}
    with pytest.raises(ValueError):
        parse_stats("공격력 +30 또는 스킬 증폭 +70")


def test_unique_and_corruption_stats(snap):
    items = {i["code"]: i for i in snap["items"]}
    assert items[201503]["uniqueStats"] == ["skillAmpRatio"]
    assert not items[204405].get("uniqueStats")
    assert items[201507]["passives"][0]["corruption"] == dict(base=.013, amp=.00002, seconds=3)
