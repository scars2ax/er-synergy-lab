import fs from "fs";
import path from "path";
import { describe, it, expect } from "vitest";
import {
  evaluateBuild,
  getCharacterArchetypes,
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

      for (const arch of archetypes.slice(0, 3)) {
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

    // Distinctness checks
    const slots = ["Weapon", "Chest", "Head", "Arm", "Leg"] as const;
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
    expect(resHp.recommendedLoadout.expectedComboDamage).toBeGreaterThan(0);
    expect(resFull.recommendedLoadout.expectedComboDamage).toBeGreaterThan(0);
    expect(resAs.recommendedLoadout.expectedSustainedDps).toBeGreaterThan(0);
  });
});
