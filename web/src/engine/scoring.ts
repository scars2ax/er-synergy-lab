import { scalingProfile, usesSkillAmp } from "./archetypes";
import { addStats, clamp, cooldownCap, midBuildStats, round, resolveAdaptive, simulateCombat, STAT_BUDGETS, STAT_KEYS } from "./combat";
import type { Stats } from "./combat";
import { STAT_LABELS_KO } from "./labels";
import type { ArchetypeDefinition, BuildAnalysisResult, CharacterData, ItemData, ItemPassive, ItemSlot, RankedItem, TierRank } from "./types";

export const ITEM_SLOTS: ItemSlot[] = ["Weapon", "Chest", "Head", "Arm", "Leg"];
const GRADE_POINTS = { Epic: 0, Legend: 4, Mythic: 7 };

function prefersHpAmp(character: CharacterData, archetype: ArchetypeDefinition) {
  return usesSkillAmp(character, archetype) && (archetype.id === "hp_amp_bruiser" ||
    (archetype.id === "sustain_fighter" && scalingProfile(character).isPureSkillAmp));
}

function canProc(passive: ItemPassive, character: CharacterData) {
  if (passive.requires === "allyProtection") return character.skills.some(s => s.protectsAlly);
  if (passive.requires === "immobilize") return character.skills.some(s => s.ccType === "hard");
  return true;
}

function passiveValue(passive: ItemPassive, character: CharacterData, archetype: ArchetypeDefinition): number {
  const profile = character.combatProfile;
  const ccShare = character.skills.filter(s => s.ccType === "hard" && !s.defensiveCcOnly &&
    s.key !== "R" && s.key !== "P").length / 3;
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
  const profile = scalingProfile(character);
  const ampBuild = usesSkillAmp(character, archetype);
  const bruiser = prefersHpAmp(character, archetype);
  const statWeights = archetype.statWeights;
  const durabilityWeight = clamp(.08 + .48 * ((statWeights.maxHp ?? 0) + (statWeights.defense ?? 0)) / 2 +
    .10 * character.combatProfile.baseTankWeight, .08, .64);
  const comboWeight = { burst: .86, sustained: .16, bruiser: .36, utility: .26, aa_dps: .12 }[archetype.combatStyle];
  for (const item of items) {
    const { active: passives } = resolvePassives(item.passives.filter(p => canProc(p, character)), valuePassive);
    const resolved = resolveAdaptive(item.stats, character, archetype);
    // Do not count a weapon's fixed AD a second time as skill affinity via basic attacks.
    const stats = addStats(baseline, ampBuild && !profile.hasAdScaling ? { ...resolved, attackPower: 0 } : resolved);
    const amp = resolved.skillAmp ?? 0;
    const hybrid = amp > 0 && (resolved.maxHp ?? 0) > 0;
    const offTypeAmp = !ampBuild && !statWeights.skillAmp && amp > 0 &&
      (!profile.hasAmpScaling || !!character.weaponProfiles?.[character.defaultWeapon]?.basicAttackAmp);
    const mismatch = offTypeAmp || (ampBuild && !profile.hasAdScaling && (resolved.attackPower ?? 0) > 0 && !amp);
    const adaptive = item.stats.adaptiveForce;
    const adaptiveLabelKo = adaptive ? `적응형 능력치 +${adaptive} (${ampBuild ? "스증 +" + 2 * adaptive : "공격력 +" + adaptive} 적용)` : undefined;
    const weight = (key: keyof Stats) => {
      if (key === "moveSpeedRatio") return statWeights.moveSpeed ?? 0;
      if (key === "basicLifeSteal") return (statWeights.lifeSteal ?? 0) * character.combatProfile.baseAaWeight;
      if (key === "criticalDamage") return (statWeights.criticalStrikeChance ?? 0) * .5;
      if (key === "ultimateCdr") return (statWeights.cooldownReduction ?? 0) * .35;
      return statWeights[key] ?? 0;
    };
    const effects = STAT_KEYS.map((key) => ({
      key,
      value: (resolved[key] ?? 0) / STAT_BUDGETS[key] * weight(key),
    })).sort((a, b) => b.value - a.value);
    const alignment = effects.reduce((sum, effect) => sum + effect.value, 0);
    // Preserve a margin between high-budget items instead of clipping every stacked defense item to 65.
    const baseScore = 17 + GRADE_POINTS[item.grade] + 30 * alignment;
    const statScore = round(baseScore < 58 ? Math.max(0, baseScore) : 58 + 12 * (1 - Math.exp((58 - baseScore) / 12)));
    const combat = simulateCombat(character, archetype, stats, passives.map(passive => ({
      ...passive, tags: passive.tags.filter(tag => tag === "cooldown_cap" || tag === "corruption"),
    })));
    const comboGain = (combat.comboDamage - baseCombat.comboDamage) / Math.max(200, baseCombat.comboDamage);
    const dpsGain = (combat.sustainedDps - baseCombat.sustainedDps) / Math.max(50, baseCombat.sustainedDps);
    const ehpGain = (combat.effectiveHp - baseCombat.effectiveHp) / Math.max(500, baseCombat.effectiveHp);
    const damageGain = comboGain * comboWeight + dpsGain * (1 - comboWeight);
    const skillSimScore = round(clamp(105 * (damageGain * (1 - durabilityWeight) + ehpGain * durabilityWeight), -20, 27));
    const passiveSynergyScore = round(clamp(passives.reduce((sum, passive) => sum + valuePassive(passive), 0), 0, 20));
    const hasAttackSynergy = (resolved.attackSpeedRatio ?? 0) > 0 ||
      passives.some(p => p.tags.some(tag => ["on_hit", "intent", "fervor", "swift_strides"].includes(tag)));
    const synergy = bruiser && hybrid ? (profile.hasHpScaling ? 15 : 10)
      : archetype.id === "as_skill_amp" && amp && hasAttackSynergy ? 12 : 0;
    const fit = statScore + skillSimScore + passiveSynergyScore + synergy;
    const rawScore = Math.max(0, mismatch ? Math.min(39, fit * .25)
      : bruiser && !amp ? Math.min(30, fit * .32) : fit);
    // Preserve separation between exceptional items as the total approaches 100.
    const score = round(rawScore <= 84 ? rawScore : 100 - 16 * Math.exp((84 - rawScore) / 16));

    const aligned = effects.filter(({ value }) => value > 0).slice(0, 2)
      .map(({ key }) => STAT_LABELS_KO[key]);
    const reasonsKo = [aligned.length ? `${aligned.join(" · ")}: ${archetype.shortLabelKo} 우선 능력치`
      : `${archetype.shortLabelKo} 우선 능력치 기여가 낮습니다.`];
    if (offTypeAmp) reasonsKo.unshift("기본 공격 빌드에서 스킬 증폭 장비를 제외합니다.");
    else if (mismatch) reasonsKo.unshift("공격력 계수가 없는 스킬에 맞지 않아 추천에서 제외합니다.");
    else if (bruiser && !amp) reasonsKo.unshift("스킬 증폭이 없어 체력+스증 빌드 점수가 낮습니다.");
    else if (synergy) reasonsKo[0] = (bruiser ? "체력과 스킬 증폭" : "공속·기본 공격 효과와 스킬 증폭") +
      `을 함께 챙겨 +${synergy}점`;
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
      item, score, mismatch, adaptiveLabelKo, tier: absoluteTier(score), rankInSlot: 0,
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
  singleBloodSample = false,
): BuildAnalysisResult["recommendedLoadout"] {
  const selected: Record<ItemSlot, RankedItem | null> = { Weapon: null, Chest: null, Head: null, Arm: null, Leg: null };
  const preferAmp = prefersHpAmp(character, archetype);
  const choices = (slot: ItemSlot, bloodSlot: ItemSlot | null) => {
    const compatible = tierListBySlot[slot].filter(r => !r.mismatch &&
      (!singleBloodSample || (r.item.grade === "Mythic") === (slot === bloodSlot)));
    if (!preferAmp) return compatible;
    const offensive = compatible.filter(({item}) => item.stats.skillAmp || item.stats.adaptiveForce);
    return offensive.length ? offensive : compatible;
  };
  const passiveValues = new Map<ItemPassive, number>();
  for (const slot of ITEM_SLOTS) {
    for (const { item } of tierListBySlot[slot]) {
      for (const passive of item.passives) passiveValues.set(passive, passiveValue(passive, character, archetype));
    }
  }
  const valuePassive = (passive: ItemPassive) => passiveValues.get(passive) ?? 0;
  function uniqueStatLosses() {
    const highest: Stats = {};
    const lost: Stats = {};
    for (const slot of ITEM_SLOTS) {
      const item = selected[slot]?.item;
      if (!item) continue;
      for (const key of item.uniqueStats ?? []) {
        const value = item.stats[key] ?? 0;
        if (highest[key]) lost[key] = (lost[key] ?? 0) + Math.min(highest[key]!, value);
        highest[key] = Math.max(highest[key] ?? 0, value);
      }
    }
    return lost;
  }

  function evaluateSelection() {
    let score = 0;
    let cdr = 0;
    const passives: ItemPassive[] = [];
    for (const slot of ITEM_SLOTS) {
      const entry = selected[slot];
      if (!entry) continue;
      score += entry.score;
      cdr += entry.item.stats.cooldownReduction ?? 0;
      for (const passive of entry.item.passives) if (canProc(passive, character)) passives.push(passive);
    }
    const { active, lostValue } = resolvePassives(passives, valuePassive);
    const lostStats = uniqueStatLosses();
    for (const key of STAT_KEYS) {
      if (lostStats[key]) score -= 30 * lostStats[key]! * (archetype.statWeights[key] ?? 0) / STAT_BUDGETS[key];
    }
    const overflow = Math.max(0, cdr - cooldownCap(active));
    const cdrWeight = archetype.statWeights.cooldownReduction ?? 0;
    return score - lostValue * 1.35 - overflow / STAT_BUDGETS.cooldownReduction * (8 + 30 * cdrWeight);
  }

  // Compare the ordinary core and each legal single-blood slot. Re-optimize
  // companion items in each case because a swap can change CDR and unique effects.
  let bestSelection = { ...selected };
  let bestScore = -Infinity;
  for (const bloodSlot of singleBloodSample ? [null, ...ITEM_SLOTS] : [null]) {
    const pools = ITEM_SLOTS.map(slot => ({ slot, candidates: choices(slot, bloodSlot) }));
    for (const { slot, candidates } of pools) selected[slot] = candidates[0] ?? null;
    let score = evaluateSelection();
    let improved: boolean;
    do {
      improved = false;
      for (const { slot, candidates } of pools) {
        let best = selected[slot];
        for (const entry of candidates) {
          selected[slot] = entry;
          const trial = evaluateSelection();
          if (trial > score + 1e-7) {
            best = entry;
            score = trial;
            improved = true;
          }
        }
        selected[slot] = best;
      }
    } while (improved);
    if (score > bestScore) {
      bestScore = score;
      bestSelection = { ...selected };
    }
  }
  Object.assign(selected, bestSelection);

  let totalStats: Stats = {};
  const equipped = ITEM_SLOTS.flatMap((slot) => selected[slot]?.item ?? []);
  for (const item of equipped) totalStats = addStats(totalStats, item.stats);
  const lostStats = uniqueStatLosses();
  for (const key of STAT_KEYS) {
    if (lostStats[key]) totalStats[key] = round((totalStats[key] ?? 0) - lostStats[key]!);
  }
  totalStats = resolveAdaptive(totalStats, character, archetype);
  const { active: activePassives } = resolvePassives(equipped.flatMap(item => item.passives)
    .filter(p => canProc(p, character)), valuePassive);
  if (totalStats.cooldownReduction !== undefined) {
    totalStats.cooldownReduction = round(clamp(totalStats.cooldownReduction, 0, cooldownCap(activePassives)));
  }
  const combat = simulateCombat(character, archetype, totalStats, activePassives);
  const sustained = simulateCombat(character, { ...archetype, fightDurationSec: 15, skillRotations: 3 },
    totalStats, activePassives);
  return {
    ...selected, totalStats, activePassives,
    expectedComboDamage: round(combat.comboDamage),
    expectedSustainedDps: round(sustained.sustainedDps),
    effectiveHp: round(combat.effectiveHp),
  };
}
