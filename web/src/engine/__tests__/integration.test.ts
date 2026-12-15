import fs from "fs";
import path from "path";
import { describe, it, expect } from "vitest";
import {
  evaluateBuild,
  getCharacterArchetypes,
  scalingProfile,
  type PatchSnapshot,
} from "../index";

const dataDir = path.resolve(__dirname, "../../../public/data");
const snap133: PatchSnapshot = JSON.parse(
  fs.readFileSync(path.join(dataDir, "patch-13.3.json"), "utf-8")
);
const snap132: PatchSnapshot = JSON.parse(
  fs.readFileSync(path.join(dataDir, "patch-13.2.json"), "utf-8")
);

describe("End-to-End Real Patch 13.3 / 13.2 Integration", () => {
  it("evaluates all 8 characters cleanly across their archetypes", () => {
    expect(snap133.characters.length).toBeGreaterThanOrEqual(8);
    expect(snap133.items.length).toBeGreaterThanOrEqual(50);
    expect(snap133.traits.length).toBeGreaterThanOrEqual(24);

    for (const char of snap133.characters) {
      const archetypes = getCharacterArchetypes(char);
      expect(archetypes.length).toBeGreaterThan(0);

      expect(archetypes[0].isMetaDefault).toBe(true);
      const profile = scalingProfile(char);
      expect(profile.isPureSkillAmp).toBe(["Estelle", "Haze", "Bianca", "Vanya"].includes(char.nameEn));
      for (const arch of archetypes) {
        const res = evaluateBuild({
          snapshot: snap133,
          previousSnapshot: snap132,
          character: char,
          weaponType: char.defaultWeapon,
          archetype: arch,
        });
        expect(res.recommendedLoadout.Weapon).not.toBeNull();
        expect(res.recommendedLoadout.Chest).not.toBeNull();
        expect(res.recommendedLoadout.Head).not.toBeNull();
        expect(res.recommendedLoadout.Arm).not.toBeNull();
        expect(res.recommendedLoadout.Leg).not.toBeNull();
        expect(res.skillRecommendation.masterOrder.length).toBeGreaterThanOrEqual(3);
        expect(res.traitRecommendation.core).toBeTruthy();
        expect(res.traitRecommendation.primarySubs.length).toBe(2);
        expect(res.traitRecommendation.secondarySubs.length).toBe(2);
      }
    }
  });

  it("produces distinct builds, skill priorities, and traits for Estelle HP+Amp vs Full Skill Amp vs AS+Skill Amp", () => {
    const estelle = snap133.characters.find((c) => c.nameEn === "Estelle");
    expect(estelle).toBeDefined();
    if (!estelle) return;

    const archetypes = getCharacterArchetypes(estelle);
    const hpAmp = archetypes.find((a) => a.id === "hp_amp_bruiser")!;
    const fullAmp = archetypes.find((a) => a.id === "full_skill_amp")!;
    const asAmp = archetypes.find((a) => a.id === "as_skill_amp")!;

    const resHp = evaluateBuild({
      snapshot: snap133,
      previousSnapshot: snap132,
      character: estelle,
      weaponType: "Axe",
      archetype: hpAmp,
    });
    const resFull = evaluateBuild({
      snapshot: snap133,
      previousSnapshot: snap132,
      character: estelle,
      weaponType: "Axe",
      archetype: fullAmp,
    });
    const resAs = evaluateBuild({
      snapshot: snap133,
      previousSnapshot: snap132,
      character: estelle,
      weaponType: "Axe",
      archetype: asAmp,
    });

    console.log("\n=== ESTELLE BUILD COMPARISON (REAL 13.3 DATA) ===");
    for (const [label, r] of [
      ["체력+스증 정석", resHp],
      ["풀스증 누킹", resFull],
      ["공속스증 지속딜", resAs],
    ] as const) {
      const items = (["Weapon", "Chest", "Head", "Arm", "Leg"] as const)
        .map((s) => `${s}:${r.recommendedLoadout[s]?.item.nameKo}(${r.recommendedLoadout[s]?.score})`)
        .join(" | ");
      console.log(`[${label}]`);
      console.log(`  Build : ${items}`);
      console.log(`  Skills: ${r.skillRecommendation.masterOrder.join(" > ")}`);
      console.log(
        `  Traits: ${r.traitRecommendation.core.trait.nameKo} (${r.traitRecommendation.primaryGroup}) + ${r.traitRecommendation.primarySubs.map((t) => t.trait.nameKo).join(", ")} / ${r.traitRecommendation.secondarySubs.map((t) => t.trait.nameKo).join(", ")}`
      );
      console.log(
        `  KPIs  : Combo=${Math.round(r.recommendedLoadout.expectedComboDamage)}, DPS=${Math.round(r.recommendedLoadout.expectedSustainedDps)}, EHP=${Math.round(r.recommendedLoadout.effectiveHp)}`
      );
    }

    const slots = ["Weapon", "Chest", "Head", "Arm", "Leg"] as const;
    for (const r of [resHp, resFull, resAs]) {
      expect(r.allRankedItems.every(({item}) => item.grade === "Legend")).toBe(true);
      expect(r.archetype.statWeights.attackPower).toBeLessThanOrEqual(.02);
      for (const slot of slots) {
        const item = r.recommendedLoadout[slot]!.item;
        expect(item.grade).toBe("Legend");
        const penBoots = r === resFull && slot === "Leg" && !item.stats.attackPower && item.stats.penetrationDefense;
        expect(item.stats.skillAmp || item.stats.adaptiveForce || penBoots, item.nameKo).toBeTruthy();
      }
      console.log(r.archetype.nameKo, "후반 혈템 후보", r.mythicUpgrades.map(({slot, upgrade, scoreDiff}) =>
        [slot, upgrade.item.nameKo, scoreDiff > 0 ? "+" + scoreDiff : scoreDiff].join(" ")).join(" | "));
      expect(r.mythicUpgrades).toHaveLength(5);
      for (const {slot, legend, upgrade, scoreDiff} of r.mythicUpgrades) {
        expect(legend.item.code).toBe(r.recommendedLoadout[slot]?.item.code);
        expect(upgrade.item.grade).toBe("Mythic");
        expect(upgrade.item.slot).toBe(slot);
        expect(scoreDiff).toBeCloseTo(upgrade.score - legend.score, 2);
      }
    }
    expect(resHp.recommendedLoadout.Weapon?.item.nameKo).toBe("네플리온");
    expect(["성법의", "레버넌트"]).toContain(resHp.recommendedLoadout.Chest?.item.nameKo);
    expect(resHp.recommendedLoadout.Head?.item.nameKo).toBe("우주 비행사의 헬멧");
    expect(resHp.recommendedLoadout.Arm?.item.nameKo).toBe("요명월");
    expect(resHp.recommendedLoadout.totalStats.maxHp).toBeGreaterThanOrEqual(400);
    expect(resFull.recommendedLoadout.totalStats.penetrationDefenseRatio).toBeGreaterThan(0);
    expect(resAs.recommendedLoadout.totalStats.attackSpeedRatio).toBeGreaterThan(.7);

    // Distinctness checks
    const hpCodes = slots.map((s) => resHp.recommendedLoadout[s]?.item.code).join(",");
    const fullCodes = slots.map((s) => resFull.recommendedLoadout[s]?.item.code).join(",");
    const asCodes = slots.map((s) => resAs.recommendedLoadout[s]?.item.code).join(",");

    expect(fullCodes).not.toBe(hpCodes);
    expect(asCodes).not.toBe(hpCodes);
    expect(asCodes).not.toBe(fullCodes);
    // Full Skill Amp should have higher skillAmp than HP bruiser
    expect(resFull.recommendedLoadout.totalStats.skillAmp ?? 0).toBeGreaterThan(
      resHp.recommendedLoadout.totalStats.skillAmp ?? 0
    );
    // AS+Skill Amp should have higher attackSpeedRatio than Full Skill Amp
    expect(resAs.recommendedLoadout.totalStats.attackSpeedRatio ?? 0).toBeGreaterThan(
      resFull.recommendedLoadout.totalStats.attackSpeedRatio ?? 0
    );
    expect(resFull.recommendedLoadout.expectedComboDamage).toBeGreaterThan(resHp.recommendedLoadout.expectedComboDamage);
    expect(resAs.recommendedLoadout.expectedSustainedDps).toBeGreaterThan(resFull.recommendedLoadout.expectedSustainedDps);
    expect(resHp.recommendedLoadout.effectiveHp).toBeGreaterThan(resAs.recommendedLoadout.effectiveHp);
    expect(resAs.recommendedLoadout.Leg?.adaptiveLabelKo).toBe("적응형 능력치 +12 (스증 +24 적용)");
    expect(resAs.recommendedLoadout.activePassives.some(p => p.tags.includes("fervor"))).toBe(true);
    expect(resHp.recommendedLoadout.expectedComboDamage).toBeGreaterThan(0);
    expect(resFull.recommendedLoadout.expectedComboDamage).toBeGreaterThan(0);
    expect(resAs.recommendedLoadout.expectedSustainedDps).toBeGreaterThan(0);
  });
});

describe("tier and loadout grade scopes", () => {
  const character = snap133.characters.find(c => c.nameEn === "Estelle")!;
  const slots = ["Weapon", "Chest", "Head", "Arm", "Leg"] as const;
  const filters = {
    legend: ["Legend"], includeMythic: ["Legend", "Mythic"], mythic: ["Mythic"], all: ["Epic", "Legend", "Mythic"]
  };
  for (const gradeFilter of Object.keys(filters) as (keyof typeof filters)[]) {
    it(`keeps ${gradeFilter} consistent across the tier list, core, upgrades, and patch movers`, () => {
      for (const archetype of getCharacterArchetypes(character).slice(0, 4)) {
        const result = evaluateBuild({snapshot: snap133, previousSnapshot: snap132, character, weaponType: "Axe", archetype, gradeFilter});
        expect(new Set(result.allRankedItems.map(r => r.item.grade))).toEqual(new Set(filters[gradeFilter]));
        const equipped = slots.map(slot => result.recommendedLoadout[slot]!.item);
        expect(equipped.every(i => filters[gradeFilter].includes(i.grade))).toBe(true);
        if (gradeFilter !== "mythic") expect(equipped.filter(i => i.grade === "Mythic").length).toBeLessThanOrEqual(1);
        expect(result.topPatchMovers.every(m => filters[gradeFilter].includes(m.item.grade))).toBe(true);
        for (const r of result.allRankedItems) {
          const stats = r.item.stats;
          if (stats.attackPower && !stats.skillAmp && !stats.adaptiveForce) {
            expect(r.score).toBeLessThan(70);
            expect(equipped).not.toContain(r.item);
          }
        }
        expect(result.mythicUpgrades.every(u => u.legend.item.grade === "Legend" && u.upgrade.item.grade === "Mythic")).toBe(true);
      }
    });
  }
});
