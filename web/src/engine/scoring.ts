import { addStats, clamp, cooldownCap, midBuildStats, round, simulateCombat, STAT_BUDGETS, STAT_KEYS } from "./combat";
import type { Stats } from "./combat";
import { STAT_LABELS_KO } from "./labels";
import type { ArchetypeDefinition, BuildAnalysisResult, CharacterData, ItemData, ItemPassive, ItemSlot, RankedItem, TierRank } from "./types";

export const ITEM_SLOTS: ItemSlot[] = ["Weapon", "Chest", "Head", "Arm", "Leg"];
const GRADE_POINTS = { Epic: 0, Legend: 4, Mythic: 7 };

function passiveValue(passive: ItemPassive, character: CharacterData, archetype: ArchetypeDefinition): number {
  const profile = character.combatProfile;
  const ccShare = character.skills.filter((skill) => skill.hasCc).length / Math.max(1, character.skills.length);
  const hasProtection = character.skills.some((skill) => skill.hasShieldOrHeal);
  const aaAffinity = .7 + .4 * profile.baseAaWeight + .04 * archetype.aaPerRotation;
  const tagAffinity = {
    intent: (character.rangeType === "melee" ? 1.12 : .95) * (.75 + .5 * profile.baseSkillWeight),
    radiance: character.rangeType === "melee" ? 1.24 : .48,
    cc_enhance: .6 + 1.15 * ccShare,
    shield_boost: hasProtection ? 1.2 : .72,
    on_hit: aaAffinity,
    fervor: aaAffinity,
    swift_strides: aaAffinity * (1.1 - .2 * profile.mobilityScore),
    corruption: .82 + .4 * profile.baseSkillWeight,
    curse: .82 + .4 * profile.baseSkillWeight,
    thorns: .75 + .52 * profile.baseTankWeight,
  };
  const weights = [...new Set(passive.tags)].map((tag) =>
    (archetype.passiveTagWeights[tag] ?? .16) *
      (tagAffinity[tag as keyof typeof tagAffinity] ?? 1),
  ).sort((a, b) => b - a);
  const fit = (weights[0] ?? 0) + .22 * (weights[1] ?? 0);
  return Math.max(0, passive.powerValue) * (0.3 + 1.15 * fit);
}

function resolvePassives(
  passives: readonly ItemPassive[],
  value: (passive: ItemPassive) => number,
): { active: ItemPassive[]; lostValue: number } {
  const groups = new Map<string, ItemPassive>();
  const active = [];
  let lostValue = 0;
  for (const passive of passives) {
    if (!passive.uniqueGroup) {
      active.push(passive);
      continue;
    }
    const existing = groups.get(passive.uniqueGroup);
    if (!existing) groups.set(passive.uniqueGroup, passive);
    else if (value(passive) > value(existing)) {
      lostValue += value(existing);
      groups.set(passive.uniqueGroup, passive);
    } else lostValue += value(passive);
  }
  return { active: [...active, ...groups.values()], lostValue };
}

function absoluteTier(score: number): TierRank {
  if (score >= 84) return "S";
  if (score >= 70) return "A";
  if (score >= 55) return "B";
  if (score >= 40) return "C";
  return "D";
}

export function rankItems(
  items: readonly ItemData[],
  character: CharacterData,
  archetype: ArchetypeDefinition,
): BuildAnalysisResult["tierListBySlot"] {
  const tierListBySlot: BuildAnalysisResult["tierListBySlot"] = { Weapon: [], Chest: [], Head: [], Arm: [], Leg: [] };
  const baseline = midBuildStats(archetype);
  const baseCombat = simulateCombat(character, archetype, baseline);
  const valuePassive = (passive: ItemPassive) => passiveValue(passive, character, archetype);
  const statWeights = archetype.statWeights;
  const durabilityWeight = clamp(.08 + .48 * ((statWeights.maxHp ?? 0) + (statWeights.defense ?? 0)) / 2 +
    .10 * character.combatProfile.baseTankWeight, .08, .64);
  const comboWeight = { burst: .86, sustained: .16, bruiser: .36, utility: .26, aa_dps: .12 }[archetype.combatStyle];
  for (const item of items) {
    const { active: passives } = resolvePassives(item.passives, valuePassive);
    const stats = addStats(baseline, item.stats);
    const effects = STAT_KEYS.map((key) => ({
      key,
      value: (item.stats[key] ?? 0) / STAT_BUDGETS[key] * (statWeights[key] ?? 0),
    })).sort((a, b) => b.value - a.value);
    const alignment = effects.reduce((sum, effect) => sum + effect.value, 0);
    const statScore = round(clamp(17 + GRADE_POINTS[item.grade] + 30 * alignment, 0, 65));
    const combat = simulateCombat(character, archetype, stats, passives.filter((passive) => passive.tags.includes("cooldown_cap"))
      .map((passive) => ({ ...passive, tags: ["cooldown_cap"] })));
    const comboGain = (combat.comboDamage - baseCombat.comboDamage) / Math.max(200, baseCombat.comboDamage);
    const dpsGain = (combat.sustainedDps - baseCombat.sustainedDps) / Math.max(50, baseCombat.sustainedDps);
    const ehpGain = (combat.effectiveHp - baseCombat.effectiveHp) / Math.max(500, baseCombat.effectiveHp);
    const damageGain = comboGain * comboWeight + dpsGain * (1 - comboWeight);
    const skillSimScore = round(clamp(105 * (damageGain * (1 - durabilityWeight) + ehpGain * durabilityWeight), -20, 27));
    const passiveSynergyScore = round(clamp(passives.reduce((sum, passive) => sum + valuePassive(passive), 0), 0, 20));
    const rawScore = Math.max(0, statScore + skillSimScore + passiveSynergyScore);
    // Preserve separation between exceptional items as the total approaches 100.
    const score = round(rawScore <= 84 ? rawScore : 100 - 16 * Math.exp((84 - rawScore) / 16));

    const aligned = effects.filter(({ value }) => value > 0).slice(0, 2)
      .map(({ key }) => STAT_LABELS_KO[key]);
    const reasonsKo = [aligned.length ? `${aligned.join(" · ")}: ${archetype.shortLabelKo} 우선 능력치`
      : `${archetype.shortLabelKo} 우선 능력치 기여가 낮습니다.`];
    const impact = [
      { name: "예상 콤보 피해", gain: comboGain, importance: comboWeight * (1 - durabilityWeight) },
      { name: "예상 지속 DPS", gain: dpsGain, importance: (1 - comboWeight) * (1 - durabilityWeight) },
      { name: "유효 체력", gain: ehpGain, importance: durabilityWeight },
    ].sort((a, b) => Math.abs(b.gain * b.importance) - Math.abs(a.gain * a.importance));
    const { name, gain } = impact[0];
    reasonsKo.push(Math.abs(gain) >= .005
      ? `${character.nameKo} ${name} ${gain > 0 ? "+" : ""}${Math.round(gain * 100)}%`
      : `${character.nameKo} 전투 지표 변화가 작습니다.`);
    if (passives.length) {
      const best = [...passives].sort((a, b) => valuePassive(b) - valuePassive(a))[0];
      reasonsKo.push(`${best.nameKo} 효과로 시너지 ${passiveSynergyScore.toFixed(1)}점`);
    }
    tierListBySlot[item.slot].push({
      item, score, tier: absoluteTier(score), rankInSlot: 0,
      breakdown: { statScore, skillSimScore, passiveSynergyScore }, reasonsKo,
    });
  }

  for (const slot of ITEM_SLOTS) {
    const list = tierListBySlot[slot];
    list.sort((a, b) => b.score - a.score || a.item.code - b.item.code);
    const relativeSThreshold = list[Math.ceil(list.length * .15) - 1]?.score ?? Infinity;
    list.forEach((entry, index) => {
      entry.rankInSlot = index + 1;
      if (list.length >= 5 && entry.score >= Math.max(70, relativeSThreshold)) entry.tier = "S";
    });
  }
  return tierListBySlot;
}

export function assembleRecommendedBuild(
  tierListBySlot: BuildAnalysisResult["tierListBySlot"],
  character: CharacterData,
  archetype: ArchetypeDefinition,
): BuildAnalysisResult["recommendedLoadout"] {
  const selected: Record<ItemSlot, RankedItem | null> = { Weapon: null, Chest: null, Head: null, Arm: null, Leg: null };
  const passiveValues = new Map<ItemPassive, number>();
  for (const slot of ITEM_SLOTS) {
    for (const { item } of tierListBySlot[slot]) {
      for (const passive of item.passives) passiveValues.set(passive, passiveValue(passive, character, archetype));
    }
  }
  const valuePassive = (passive: ItemPassive) => passiveValues.get(passive) ?? 0;
  function evaluateSelection() {
    let score = 0;
    let cdr = 0;
    const passives: ItemPassive[] = [];
    for (const slot of ITEM_SLOTS) {
      const entry = selected[slot];
      if (!entry) continue;
      score += entry.score;
      cdr += entry.item.stats.cooldownReduction ?? 0;
      for (const passive of entry.item.passives) passives.push(passive);
    }
    const { active, lostValue } = resolvePassives(passives, valuePassive);
    const overflow = Math.max(0, cdr - cooldownCap(active));
    const cdrWeight = archetype.statWeights.cooldownReduction ?? 0;
    return score - lostValue * 1.35 - overflow / STAT_BUDGETS.cooldownReduction * (8 + 30 * cdrWeight);
  }

  for (const slot of ITEM_SLOTS) {
    let best: RankedItem | null = null;
    let bestScore = -Infinity;
    for (const entry of tierListBySlot[slot]) {
      selected[slot] = entry;
      const score = evaluateSelection();
      if (score > bestScore) {
        bestScore = score;
        best = entry;
      }
    }
    selected[slot] = best;
  }
  let improved: boolean;
  do {
    improved = false;
    let bestScore = evaluateSelection();
    for (const slot of ITEM_SLOTS) {
      let best = selected[slot];
      for (const entry of tierListBySlot[slot]) {
        selected[slot] = entry;
        const score = evaluateSelection();
        if (score > bestScore + 1e-7) {
          best = entry;
          bestScore = score;
          improved = true;
        }
      }
      selected[slot] = best;
    }
  } while (improved);

  let totalStats: Stats = {};
  const equipped = ITEM_SLOTS.flatMap((slot) => selected[slot]?.item ?? []);
  for (const item of equipped) totalStats = addStats(totalStats, item.stats);
  const { active: activePassives } = resolvePassives(equipped.flatMap((item) => item.passives), valuePassive);
  if (totalStats.cooldownReduction !== undefined) {
    totalStats.cooldownReduction = round(clamp(totalStats.cooldownReduction, 0, cooldownCap(activePassives)));
  }
  const combat = simulateCombat(character, archetype, totalStats, activePassives);
  return {
    ...selected, totalStats, activePassives,
    expectedComboDamage: round(combat.comboDamage),
    expectedSustainedDps: round(combat.sustainedDps),
    effectiveHp: round(combat.effectiveHp),
  };
}
