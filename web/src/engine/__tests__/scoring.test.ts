import { simulateCombat } from "../combat";
import { describe, expect, it } from "vitest";
import { ARCHETYPE_PRESETS, evaluateBuild, getCharacterArchetypes } from "@/engine";
import type {
  ArchetypeId, CharacterData, ItemData, ItemPassive, PatchSnapshot, SkillScaling, TraitData,
} from "@/engine";

function skill(
  key: SkillScaling["key"], nameKo: string, baseDamage: number[],
  cooldown: number[], changes: Partial<SkillScaling> = {},
): SkillScaling {
  return {
    key, nameKo, baseDamage, cooldown, iconUrl: "", descriptionKo: "",
    skillAmpCoeff: 0, attackPowerCoeff: 0, maxHpCoeff: 0, attackSpeedSynergy: 0,
    hasCc: false, hasShieldOrHeal: false, isAutoAttackResetOrBuff: false, hitCount: 1,
    tags: [], ...changes,
  };
}

const estelle: CharacterData = {
  code: 56, nameKo: "에스텔", nameEn: "Estelle", roleKo: "탱커 / 브루저",
  weaponTypes: ["Axe"], defaultWeapon: "Axe", rangeType: "melee",
  portraitUrl: "", profileUrl: "", lobbyUrl: "",
  baseStats: { maxHp: 950, hpPerLevel: 80, attackPower: 36, attackPowerPerLevel: 4.2,
    defense: 42, defensePerLevel: 3, attackSpeed: .72, moveSpeed: 3.55 },
  combatProfile: { baseAaWeight: .45, baseSkillWeight: .83, baseTankWeight: .88, mobilityScore: .56 },
  skills: [
    skill("P", "소방관의 소명", [0, 0, 0], [0, 0, 0], { hasShieldOrHeal: true }),
    skill("Q", "진압", [50, 80, 110, 140, 170], [8, 7.25, 6.5, 5.75, 5],
      { skillAmpCoeff: .42, maxHpCoeff: .05, attackSpeedSynergy: .9, hasCc: true, isAutoAttackResetOrBuff: true }),
    skill("W", "선제 대응", [20, 50, 80, 110, 140], [11, 10.5, 10, 9.5, 9],
      { skillAmpCoeff: .65, hasCc: true }),
    skill("E", "방패 방어", [10, 20, 30, 40, 50], [16, 15, 14, 13, 12],
      { skillAmpCoeff: .25, maxHpCoeff: .008, hasCc: true, hasShieldOrHeal: true, hitCount: 6 }),
    skill("R", "헬기 호출", [180, 270, 360], [95, 80, 65],
      { skillAmpCoeff: .95, maxHpCoeff: .10, hasShieldOrHeal: true }),
  ],
  recommendedArchetypes: [
    { archetypeId: "hp_amp_bruiser", labelKo: "에스텔 정석", taglineKo: "체력 계수 활용",
      isMetaDefault: true, statWeightOverrides: { defense: .94 }, passiveTagBoosts: { radiance: 1 } },
  ],
};

const aya: CharacterData = {
  ...estelle, code: 2, nameKo: "아야", nameEn: "Aya", roleKo: "원거리 딜러", rangeType: "ranged",
  weaponTypes: ["Pistol", "AssaultRifle"], defaultWeapon: "AssaultRifle", recommendedArchetypes: [],
  combatProfile: { baseAaWeight: .86, baseSkillWeight: .65, baseTankWeight: .15, mobilityScore: .76 },
  skills: [
    skill("P", "아야의 정의", [0, 0, 0], [30, 25, 20], { hasShieldOrHeal: true }),
    skill("Q", "2연발", [45, 75, 105, 135, 165], [10, 9.5, 9, 8.5, 8],
      { attackPowerCoeff: .45, skillAmpCoeff: .52, hitCount: 2 }),
    skill("W", "고정 사격", [15, 26, 37, 48, 59], [16, 15, 14, 13, 12],
      { attackPowerCoeff: .28, skillAmpCoeff: .31, attackSpeedSynergy: .25, hitCount: 6 }),
    skill("E", "무빙턴", [0, 0, 0, 0, 0], [19, 17, 15, 13, 11]),
    skill("R", "공포탄", [140, 230, 320], [85, 75, 65], { skillAmpCoeff: .75, hasCc: true }),
  ],
};

function passive(
  id: string, tags: ItemPassive["tags"], powerValue: number, uniqueGroup?: string,
): ItemPassive {
  return { id, nameKo: id, descriptionKo: "", tags, powerValue, uniqueGroup };
}

function item(
  code: number, nameKo: string, slot: ItemData["slot"], stats: ItemData["stats"],
  passives: ItemPassive[] = [], grade: ItemData["grade"] = "Legend",
): ItemData {
  return { code, nameKo, nameEn: nameKo, slot, stats, passives, grade, iconUrl: "",
    weaponType: slot === "Weapon" ? "Axe" : undefined };
}

const nuke = item(10, "저주 도끼", "Weapon",
  { skillAmp: 123, skillAmpRatio: .13, penetrationDefense: 16 },
  [passive("저주", ["curse"], 8, "curse"), passive("의념", ["intent"], 5, "intent")], "Mythic");
const tank = item(11, "체력 도끼", "Weapon",
  { maxHp: 330, defense: 24, skillAmp: 43, cooldownReduction: .1 },
  [passive("광휘", ["radiance"], 8, "radiance")]);
const fast = item(12, "열정 도끼", "Weapon", { attackSpeedRatio: .58, skillAmp: 100, lifeSteal: .08 },
  [passive("열정", ["fervor", "on_hit"], 9, "fervor")], "Mythic");

function trait(
  code: number, nameKo: string, group: TraitData["group"], tier: TraitData["tier"],
  playstyleTags: string[], statAffinities: TraitData["statAffinities"] = {},
  passiveSynergies: TraitData["passiveSynergies"] = [],
): TraitData {
  return { code, iconCode: code, nameKo, group, groupKo: group, tier, playstyleTags, statAffinities,
    passiveSynergies, iconUrl: "", descriptionKo: "" };
}

const traits = [
  trait(1, "아드레날린", "Havoc", "Core", ["as_amp", "sustained", "on_hit"],
    { attackSpeedRatio: 1 }, ["fervor", "on_hit"]),
  trait(2, "벽력", "Havoc", "Sub1", ["as_amp", "on_hit"], { attackSpeedRatio: .8 }, ["on_hit"]),
  trait(3, "신속", "Havoc", "Sub2", ["sustained"], { attackSpeedRatio: .7 }, ["swift_strides"]),
  trait(4, "불괴", "Fortification", "Core", ["bruiser", "tank", "melee"], { maxHp: 1, defense: 1 }),
  trait(5, "견고", "Fortification", "Sub1", ["tank"], { defense: .8 }),
  trait(6, "특공대", "Fortification", "Sub2", ["tank"], { maxHp: .7 }),
  trait(7, "흡혈마", "Chaos", "Core", ["full_amp", "burst"], { skillAmp: 1 }, ["curse"]),
  trait(8, "한파", "Chaos", "Sub1", ["full_amp"], { skillAmp: .8 }),
  trait(9, "열세극복", "Chaos", "Sub2", ["burst"], { penetrationDefense: .8 }),
  trait(10, "헌신", "Support", "Core", ["utility", "shield"], { cooldownReduction: .7 }),
];

function patch(items: ItemData[], patchVersion = "13.3"): PatchSnapshot {
  return {
    patchVersion, releaseDate: "2026-12-10", sourceTitle: "", sourceUrl: "", generatedAt: "",
    assetBaseUrl: "", dataSource: "hybrid_seed", characters: [estelle, aya], items, traits, patchNotes: [],
  };
}

function run(id: ArchetypeId, items: ItemData[], options: Partial<Parameters<typeof evaluateBuild>[0]> = {}) {
  const archetype = ARCHETYPE_PRESETS.find((preset) => preset.id === id)!;
  return evaluateBuild({ snapshot: patch(items), character: estelle, weaponType: "Axe", archetype, gradeFilter: "all", ...options });
}

describe("hybrid build engine", () => {
  it("specializes Estelle's burst and HP scaling across archetypes", () => {
    const burst = run("full_skill_amp", [tank, nuke, fast]);
    const bruiser = run("hp_amp_bruiser", [tank, nuke, fast]);
    expect(burst.tierListBySlot.Weapon[0]).toMatchObject({ item: { code: nuke.code }, tier: "S" });
    expect(bruiser.tierListBySlot.Weapon[0].item.code).toBe(tank.code);
    expect(burst.recommendedLoadout.expectedComboDamage).toBeGreaterThan(bruiser.recommendedLoadout.expectedComboDamage);
    expect(bruiser.recommendedLoadout.effectiveHp).toBeGreaterThan(burst.recommendedLoadout.effectiveHp);
    const withoutHpScaling = { ...estelle, skills: estelle.skills.map((entry) => ({ ...entry, maxHpCoeff: 0 })) };
    const noScaling = run("hp_amp_bruiser", [tank], { character: withoutHpScaling });
    expect(bruiser.tierListBySlot.Weapon[0].breakdown.skillSimScore)
      .toBeGreaterThan(noScaling.tierListBySlot.Weapon[0].breakdown.skillSimScore);
    expect(burst.tierListBySlot.Weapon[0].reasonsKo).toHaveLength(3);
  });

  it("promotes on-hit gear, Estelle's AA reset, and attack-speed traits", () => {
    const result = run("as_skill_amp", [tank, nuke, fast]);
    expect(result.tierListBySlot.Weapon[0].item.code, JSON.stringify(result.tierListBySlot.Weapon.map(
      ({ item, score, breakdown }) => ({ code: item.code, score, ...breakdown }),
    ))).toBe(fast.code);
    expect(result.recommendedLoadout.expectedSustainedDps)
      .toBeGreaterThan(run("as_skill_amp", [tank]).recommendedLoadout.expectedSustainedDps);
    expect(result.skillRecommendation.masterOrder.slice(0, 2)).toEqual(["R", "Q"]);
    expect(result.skillRecommendation.skillBreakdowns.find(({ key }) => key === "Q")?.reasonKo).toContain("강화 평타");
    const { core, primaryGroup, primarySubs, secondaryGroup, secondarySubs, alternativeCores } = result.traitRecommendation;
    expect(core.trait.nameKo).toBe("아드레날린");
    expect(core.reasonKo).toContain("열정");
    expect(primarySubs.map(({ trait }) => trait.nameKo)).toEqual(["벽력", "신속"]);
    expect(secondaryGroup).not.toBe(primaryGroup);
    expect(secondarySubs).toHaveLength(2);
    expect(alternativeCores).toHaveLength(3);
  });

  it("chooses a close alternative over a duplicate unique passive across five slots", () => {
    const chest = item(20, "의념 갑옷", "Chest", { skillAmp: 80 }, [passive("의념", ["intent"], 6, "intent")]);
    const alternative = item(21, "저주 갑옷", "Chest", { skillAmp: 76 }, [passive("잔류 저주", ["curse"], 3, "other_curse")]);
    const result = run("full_skill_amp", [nuke, chest, alternative,
      item(22, "모자", "Head", { skillAmp: 70 }), item(23, "팔찌", "Arm", { skillAmp: 50 }),
      item(24, "신발", "Leg", { moveSpeed: .18 }),
    ]);
    expect(result.tierListBySlot.Chest[0].item.code).toBe(chest.code);
    expect(result.recommendedLoadout.Chest?.item.code).toBe(alternative.code);
    expect(result.recommendedLoadout.totalStats.skillAmp).toBe(319);
    expect(result.recommendedLoadout.activePassives.filter(({ uniqueGroup }) => uniqueGroup === "intent")).toHaveLength(1);
    expect(run("full_skill_amp", [nuke, chest]).recommendedLoadout.activePassives
      .filter(({ uniqueGroup }) => uniqueGroup === "intent")).toHaveLength(1);
  });

  it("clips excess CDR and grants extra headroom for the cap passive", () => {
    const head = item(30, "쿨감 모자", "Head", { cooldownReduction: .29 });
    const chest = item(31, "쿨감 갑옷", "Chest", { cooldownReduction: .18 });
    const capped = run("cdr_utility", [head, chest]);
    const raised = run("cdr_utility", [
      { ...head, passives: [passive("쿨감 한도", ["cooldown_cap"], 5)] }, chest,
    ]);
    expect(capped.recommendedLoadout.totalStats.cooldownReduction).toBe(.4);
    expect(raised.recommendedLoadout.totalStats.cooldownReduction).toBe(.47);
    expect(raised.recommendedLoadout.expectedSustainedDps).toBeGreaterThan(capped.recommendedLoadout.expectedSustainedDps);
  });

  it("retains preset overrides and applies either slider scale deterministically", () => {
    const presets = getCharacterArchetypes(estelle);
    expect(presets[0]).toMatchObject({
      id: "hp_amp_bruiser", nameKo: "에스텔 정석", taglineKo: "체력 계수 활용",
      isMetaDefault: true, statWeights: { defense: .94, maxHp: 1 },
    });
    expect(presets).toHaveLength(8);
    const customWeights = { maxHp: 100, defense: 100, skillAmp: 0, skillAmpRatio: 0,
      penetrationDefense: 0, penetrationDefenseRatio: 0, attackSpeedRatio: 0 };
    const custom = run("full_skill_amp", [nuke, tank], { customWeights });
    const normalized = run("full_skill_amp", [tank, nuke], {
      customWeights: { ...customWeights, maxHp: 1, defense: 1 },
    });
    expect(custom.recommendedLoadout.Weapon?.item.code).toBe(tank.code);
    expect(custom).toEqual(normalized);
    expect(custom.archetype.statWeights.cooldownReduction).toBe(.61);
  });

  it("reports signed patch movement, prior tiers, and new items", () => {
    const current = [nuke, tank, fast];
    const previous = patch([{ ...nuke, stats: { skillAmp: 15 }, passives: [] }, tank], "13.2");
    const withoutDiff = run("full_skill_amp", previous.items);
    const result = run("full_skill_amp", current, { previousSnapshot: previous });
    const entry = result.tierListBySlot.Weapon[0];
    const old = withoutDiff.allRankedItems.find(({ item }) => item.code === nuke.code)!;
    expect(entry.patchDelta).toEqual({
      scoreDiff: Number((entry.score - old.score).toFixed(2)), rankDiff: 1, prevTier: old.tier,
    });
    expect(result.allRankedItems.find(({ item }) => item.code === tank.code)?.patchDelta)
      .toMatchObject({ scoreDiff: 0, rankDiff: -2 });
    expect(result.allRankedItems.find(({ item }) => item.code === fast.code)?.patchDelta)
      .toEqual({ scoreDiff: 0, rankDiff: 0, isNew: true });
    expect(result.topPatchMovers[0]).toMatchObject({
      item: { code: nuke.code }, prevTier: old.tier, currTier: entry.tier, scoreDiff: entry.patchDelta?.scoreDiff,
    });
    expect(result.recommendedLoadout.Weapon).toBe(entry);
  });

  it("filters Aya's weapon and grade choices and generates a legal skill order", () => {
    const ar = { ...item(40, "치명 소총", "Weapon", { attackPower: 72, attackSpeedRatio: .36,
      criticalStrikeChance: .32 }), weaponType: "AssaultRifle" as const };
    const epic = { ...ar, code: 41, grade: "Epic" as const };
    const pistol = { ...ar, code: 42, weaponType: "Pistol" as const };
    const result = run("crit_aa", [nuke, ar, epic, pistol], {
      character: aya, weaponType: "AssaultRifle", gradeFilter: ["Legend"],
    });
    expect(result.allRankedItems.map(({ item }) => item.code)).toEqual([40]);
    expect(result.recommendedLoadout.Chest).toBeNull();
    const { fullOrder18, masterOrder, skillBreakdowns } = result.skillRecommendation;
    expect(masterOrder[0]).toBe("R");
    expect(new Set(masterOrder)).toEqual(new Set(["R", "Q", "W", "E"]));
    expect(fullOrder18).toHaveLength(18);
    const ranks = { P: 1, Q: 0, W: 0, E: 0, R: 0 };
    fullOrder18.forEach((key, index) => {
      const level = index + 1;
      ranks[key]++;
      expect(key === "R").toBe([6, 11, 16].includes(level));
      if (key === "P") expect(level >= (ranks.P === 2 ? 5 : 9)).toBe(true);
      else if (key !== "R") expect(ranks[key]).toBeLessThanOrEqual(Math.min(5, Math.ceil(level / 2)));
    });
    expect(ranks.P).toBe(3);
    expect(skillBreakdowns.reduce((sum, skill) => sum + skill.contributionPct, 0)).toBeCloseTo(100, 1);
    expect(skillBreakdowns.find(({ key }) => key === "Q")?.nameKo).toBe("2연발");
  });
});

describe("build constraints", () => {
  it("keeps default tiers and core Legend-only and compares upgrades against the same core", () => {
    const result = run("full_skill_amp", [tank, nuke], {gradeFilter: undefined});
    expect(result.allRankedItems.map(r => r.item.code)).toEqual([tank.code]);
    expect(result.recommendedLoadout.Weapon?.item.code).toBe(tank.code);
    expect(result.mythicUpgrades[0].scoreDiff).toBeGreaterThan(0);
  });
  it("converts the adaptive portion just once and keeps flat AD separate", () => {
    const hybrid = item(61, "적응형", "Weapon", { attackPower: 50, adaptiveForce: 59 });
    const amp = run("full_skill_amp", [hybrid]);
    expect(amp.recommendedLoadout.totalStats).toEqual({ attackPower: 50, skillAmp: 118 });
    expect(run("crit_aa", [hybrid], {character: aya}).recommendedLoadout.totalStats).toEqual({ attackPower: 109 });
    expect(amp.recommendedLoadout.expectedComboDamage).toBe(run("full_skill_amp", [
      {...hybrid, stats: {attackPower: 50, skillAmp: 118}}
    ]).recommendedLoadout.expectedComboDamage);
  });
  it.each(["hp_amp_bruiser","full_skill_amp","as_skill_amp","cdr_utility"] as const)(
    "keeps pure AD out even with sliders and no alternatives for %s", (id) => {
      const ad = item(62, "공격", "Weapon", {attackPower: 200, attackSpeedRatio: .8, maxHp: 800}, fast.passives);
      const r = run(id, [ad], {customWeights: {attackPower: 100}});
      expect(r.archetype.statWeights.attackPower).toBeLessThanOrEqual(.02);
      expect(r.allRankedItems[0].score).toBeLessThan(70);
      expect(r.recommendedLoadout.Weapon).toBeNull();
    });
  it("prefers hybrid items over pure defenses", () => {
    const armor = item(63, "방어", "Chest", {defense: 48, maxHp: 500, cooldownReduction: .2}, tank.passives);
    const hybrid = item(64, "혼합", "Chest", {maxHp: 200, skillAmp: 50});
    expect(run("hp_amp_bruiser", [armor,hybrid]).recommendedLoadout.Chest?.item.code).toBe(64);
  });
});

it("does not add duplicate unique amp ratios but retains ordinary ratios", () => {
  const rows = [item(71, "A", "Head", {skillAmpRatio: .25}), item(72, "B", "Chest", {skillAmpRatio: .25})]
    .map(i => ({...i, uniqueStats: ["skillAmpRatio" as const]}));
  rows.push({...item(73, "C", "Leg", {skillAmpRatio: .05}), uniqueStats: []});
  expect(run("full_skill_amp", rows).recommendedLoadout.totalStats.skillAmpRatio).toBeCloseTo(.3);
});

it("resolves raw adaptive stats in direct combat and accepts explicit AD builds", () => {
  for (const id of ["crit_aa", "full_skill_amp"] as const) {
    const preset = ARCHETYPE_PRESETS.find(a => a.id === id)!;
    const raw = {attackPower: 50, adaptiveForce: 59};
    const resolved = id === "crit_aa" ? {attackPower: 109} : {attackPower: 50, skillAmp: 118};
    expect(simulateCombat(estelle, preset, raw)).toEqual(simulateCombat(estelle, preset, resolved));
    expect(raw).toEqual({attackPower: 50, adaptiveForce: 59});
  }
});
