import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { ARCHETYPE_PRESETS, evaluateBuild, getCharacterArchetypes, scalingProfile, usesSkillAmp, type PatchSnapshot } from "../index";
import { ITEM_SLOTS } from "../scoring";
import { recommendTraits } from "../recommender";
import { simulateCombat } from "../combat";

const snapshot: PatchSnapshot = JSON.parse(fs.readFileSync(
  path.resolve(__dirname, "../../../public/data/patch-13.3.json"), "utf8"));
const characters = snapshot.characters;
const routes = characters.flatMap(character => character.weaponTypes.map(weaponType => ({ character, weaponType })));
const rows = routes.flatMap(({ character, weaponType }) =>
  getCharacterArchetypes(character, weaponType).map(archetype => ({
    title: [character.nameKo, weaponType, archetype.shortLabelKo].join(" / "),
    character, weaponType, archetype,
  })));
const shielding = [7200501, 7200301, 7100401, 7000401];
const aaCores = [7000601, 7000701];
const audit: string[] = [];
afterAll(() => {
  if (!process.env.ER_AUDIT) return;
  const fields = ["실험체", "무기군", "분류", "프리셋", "무기", "옷", "머리", "팔", "다리", "우선순위",
    "1~18레벨", "핵심", "주 보조", "부 보조", "대체 핵심"];
  console.log(["| " + fields.join(" | ") + " |", "|" + "---|".repeat(fields.length), ...audit].join("\n"));
});

it("covers all eight kits, all weapons and every preset", () => {
  expect(characters.map(c => c.code).sort((a,b) => a-b)).toEqual([1,2,7,22,42,55,58,64]);
  expect(routes).toHaveLength(14);
  expect(ARCHETYPE_PRESETS).toHaveLength(8);
  for (const { character, weaponType } of routes) {
    const presets = getCharacterArchetypes(character, weaponType);
    expect(new Set(presets.map(a => a.id))).toEqual(new Set(ARCHETYPE_PRESETS.map(a => a.id)));
    expect(presets.filter(a => a.isMetaDefault)).toEqual([presets[0]]);
  }
});

describe("13.3 loadouts and trigger eligibility", () => {
  it.each(rows)("$title", ({ character, weaponType, archetype }) => {
    const r = evaluateBuild({ snapshot, character, weaponType, archetype });
    const { core, primarySubs, secondarySubs, alternativeCores, secondaryGroup } = r.traitRecommendation;
    const picks = [core, ...alternativeCores, ...primarySubs, ...secondarySubs];
    const codes = picks.map(t => t.trait.code);
    expect(new Set(codes).size).toBe(8);
    expect(primarySubs.map(t => t.trait.tier)).toEqual(["Sub1", "Sub2"]);
    expect(secondarySubs).toHaveLength(2);
    expect(secondaryGroup).not.toBe(core.trait.group);
    expect(picks.every(p => p.score > 0)).toBe(true);
    const id = character.code;
    const preset = archetype.id;
    const forbidden = [7110801]; // camping
    if ([2, 42, 58, 64].includes(id)) forbidden.push(7100101, 7100201, 7100501, 7300301);
    if ([1, 2, 22, 58, 64].includes(id)) forbidden.push(7100101, 7210101);
    if (id === 58 && !shielding.includes(core.trait.code)) forbidden.push(7200101, 7110101);
    if ([1,22].includes(id)) forbidden.push(7000501, 7300201);
    if (archetype.aaPerRotation < 5) forbidden.push(...aaCores);
    expect(picks.filter(t => forbidden.includes(t.trait.code)).map(t => t.trait.nameKo)).toEqual([]);
    for (const p of picks.filter(t => t.trait.group === "Support" && t.trait.tier === "Sub2"))
      expect([7210801,7211101]).toContain(p.trait.code);
    const gear = r.recommendedLoadout;
    if (id !== 55) expect(gear.activePassives.map(p => p.nameKo)).not.toContain("유대");
    if (id === 64 && preset === "hp_amp_bruiser") expect(gear.Arm?.item.nameKo).not.toBe("클라다 반지");
    expect(gear.Weapon?.item.weaponType).toBe(weaponType);
    for (const slot of ITEM_SLOTS) expect(gear[slot]?.item.grade).toBe("Legend");
    const { masterOrder, fullOrder18 } = r.skillRecommendation;
    expect(masterOrder[0]).toBe("R");
    expect(masterOrder.filter(k => k !== "P").sort()).toEqual(["E","Q","R","W"]);
    expect(fullOrder18).toHaveLength(18);
    expect(fullOrder18.flatMap((k,i) => k === "R" ? [i+1] : [])).toEqual([6,11,16]);
    if (archetype.isMetaDefault) {
      expect(fullOrder18.slice(0,15).join("")).toBe(character.weaponProfiles?.[weaponType]?.skillOrder);
      if (id === 7 && weaponType === "Glove") expect(["아드레날린", "응징"]).toContain(core.trait.nameKo);
      if (id === 22) expect(["응징", "흡혈마"]).toContain(core.trait.nameKo);
      if (id === 58) expect(core.trait.nameKo).toBe("벽력");
    }
    const ranks = { P: 1, Q: 0, W: 0, E: 0, R: 0 };
    fullOrder18.forEach((key, i) => {
      ranks[key]++;
      const limit = key === "P" ? 1 + Number(i >= 4) + Number(i >= 8) :
        key === "R" ? 3 : Math.min(5, Math.ceil((i+1)/2));
      expect(ranks[key]).toBeLessThanOrEqual(limit);
    });
    if (scalingProfile(character).isPureSkillAmp && ["hp_amp_bruiser","sustain_fighter"].includes(preset)) {
      expect(gear.Arm!.item.stats.skillAmp ?? 0).toBeGreaterThan(0);
      const armScore = (code: number) => r.tierListBySlot.Arm.find(a => a.item.code === code)!.score;
      expect(armScore(705607)).toBeLessThan(Math.min(armScore(705619), armScore(205406)));
    }
    if (id === 64 && preset === "hp_amp_bruiser") {
      expect(["헌신","흡혈마","도깨비불","벽력"]).toContain(core.trait.nameKo);
      expect(codes).toContain(7200501);
    }
    if (id === 7 && weaponType === "Glove") {
      expect(usesSkillAmp(character, archetype)).toBe(false);
      expect(gear.Weapon?.item.stats.skillAmp).toBeFalsy();
      if (archetype.isMetaDefault) {
        expect(preset).toBe("sustain_fighter");
        expect(gear.totalStats.attackPower).toBeGreaterThan(0);
        expect(gear.totalStats.maxHp).toBeGreaterThan(0);
        expect(masterOrder.filter(k => k !== "P")).toEqual(["R","W","E","Q"]);
      }
    }
    if (id === 2 && archetype.isMetaDefault) {
      expect(preset).toBe(weaponType === "AssaultRifle" ? "crit_aa" : "full_skill_amp");
      expect(core.trait.nameKo).toBe(weaponType === "AssaultRifle" ? "아드레날린" : "벽력");
    }
    if (id === 55 && ["hp_amp_bruiser","full_skill_amp","as_skill_amp"].includes(preset)) {
      for (const slot of ITEM_SLOTS) {
        const s = gear[slot]!.item.stats;
        expect(s.attackPower && !s.skillAmp && !s.adaptiveForce).toBeFalsy();
      }
      if (preset === "hp_amp_bruiser") {
        expect(core.trait.nameKo).toBe("금강");
        expect(secondaryGroup).toBe("Support");
        expect(secondarySubs.map(s => s.trait.nameKo).sort()).toEqual(["가시 덤불","초재생"]);
        expect(masterOrder.filter(k => k !== "P")).toEqual(["R","W","E","Q"]);
      } else if (preset === "as_skill_amp") {
        expect([...aaCores, 7300101, 7000401]).toContain(core.trait.code);
        expect(masterOrder[1]).toBe("Q");
      } else {
        expect([7300101,7300201,7000501,7000201]).toContain(core.trait.code);
        expect(gear.totalStats.skillAmpRatio).toBeGreaterThanOrEqual(.25);
      }
      if (preset !== "as_skill_amp") {
        const chest = (code: number) => r.tierListBySlot.Chest.find(i => i.item.code === code)!;
        const holy = chest(202503);
        expect(holy.item.stats).toEqual({ defense:30, skillAmp:120, skillAmpRatio:.25 });
        expect(holy.item.uniqueStats).toEqual(["skillAmpRatio"]);
        expect(gear.totalStats.skillAmpRatio ?? 0).toBeLessThanOrEqual(.30);
        if (preset === "hp_amp_bruiser") expect(gear.Chest!.score).toBeGreaterThan(holy.score);
        if (process.env.ER_AUDIT) console.log("chest", preset, holy.score, chest(202526).score);
      }
    }
    if (process.env.ER_AUDIT) {
      const names = (list: typeof primarySubs) => list.map(t => t.trait.nameKo).join(", ");
      audit.push("| " + [character.nameKo, weaponType, archetype.isMetaDefault ? "기본" :
        character.recommendedArchetypes.some(a => a.archetypeId === preset) ? "특화" : "실험",
        archetype.shortLabelKo, ...ITEM_SLOTS.map(s => gear[s]!.item.nameKo), masterOrder.join("→"),
        fullOrder18.join(""), core.trait.nameKo, names(primarySubs), names(secondarySubs), names(alternativeCores),
      ].join(" | ") + " |");
    }
  });
});

it("checks the actual basic CC and selected core even with constrained candidates", () => {
  const c = characters.find(c => c.code === 55)!;
  const noBasic = { ...c, skills: c.skills.map(s => s.key === "R" ? s : { ...s, ccType: "soft" as const }) };
  const a = getCharacterArchetypes(c)[0];
  const tr = recommendTraits(snapshot.traits, noBasic, a);
  expect([tr.core, ...tr.alternativeCores, ...tr.secondarySubs, ...tr.primarySubs]
    .some(t => [7100101,7210101].includes(t.trait.code))).toBe(false);
  const haze = characters.find(c => c.code === 58)!;
  for (const code of [...shielding, 7000501]) {
    const limited = snapshot.traits.filter(t => t.code === code || [7200101,7110101,7210801,7111201].includes(t.code));
    const result = recommendTraits(limited, haze, a);
    expect([...result.primarySubs,...result.secondarySubs].some(t => [7200101,7110101].includes(t.trait.code)))
      .toBe(shielding.includes(code));
  }
});

it("applies mastery to actual skill damage and separate defense buffs", () => {
  const c = characters.find(c => c.code === 7)!;
  const a = getCharacterArchetypes(c)[0];
  const cast = (defaultWeapon: "Glove" | "Tonfa", skillAmp: number) =>
    simulateCombat({ ...c, defaultWeapon }, a, { skillAmp }).skillResults;
  expect(cast("Tonfa",100)[1].comboDamage).toBeGreaterThan(cast("Glove",100)[1].comboDamage);
  expect(cast("Tonfa",0)[1].comboDamage).toEqual(cast("Glove",0)[1].comboDamage);
  expect(cast("Glove",0)[2].damage).toBe(0);
  const bonusAdDamage = simulateCombat(c, a, {attackPower:100}).skillResults[3].comboDamage - cast("Glove",0)[3].comboDamage;
  expect(bonusAdDamage).toBeCloseTo((70 + 75) * 100 / 205);
  expect(simulateCombat(c,a,{defense:50}).effectiveHp).toBeGreaterThan(
    simulateCombat(c,a,{defense:50},[],{W:1}).effectiveHp);
});

it("respects Aya's volley cap and Jackie's weapon-specific empowered hit", () => {
  const aya = characters.find(c => c.code === 2)!;
  const a = getCharacterArchetypes(aya)[0];
  const volley = (attackSpeedRatio: number) => simulateCombat(aya,a,{attackSpeedRatio}).skillResults[2].comboDamage;
  expect(volley(.2)/volley(0)).toBeCloseTo(10/9);
  expect(volley(1)).toBe(volley(.2));
  const jackie = characters.find(c => c.code === 1)!;
  const hit = (defaultWeapon: "Axe" | "DualSword") =>
    simulateCombat({...jackie,defaultWeapon},a,{}).skillResults[2].comboDamage;
  const ad = jackie.baseStats.attackPower + 17 * jackie.baseStats.attackPowerPerLevel;
  expect(hit("DualSword") - hit("Axe")).toBeCloseTo(ad * (1.2 * (1 + 18 * .018) - (1 + 18 * .021)) * 100 / 205);
});
