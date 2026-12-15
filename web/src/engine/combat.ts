import { usesSkillAmp } from "./archetypes";
import type { ArchetypeDefinition, CharacterData, ItemPassive, SkillKey, SkillScaling, StatKey } from "./types";

export type Stats = Partial<Record<StatKey, number>>;
export const STAT_BUDGETS: Record<StatKey, number> = {
  adaptiveForce: 50, moveSpeedRatio: .07, vision: 1.5, basicLifeSteal: .15,
  criticalDamage: .1, healingRatio: .1, ultimateCdr: .25, tacticalCdr: .25,
  attackPower: 75, skillAmp: 95, skillAmpRatio: .15, attackSpeedRatio: .40,
  criticalStrikeChance: .30, maxHp: 280, defense: 25, cooldownReduction: .20,
  penetrationDefense: 18, penetrationDefenseRatio: .18, moveSpeed: .25,
  lifeSteal: .15, hpRegenRatio: .75, tenacity: .20, attackRange: .6,
};
export const STAT_KEYS = Object.keys(STAT_BUDGETS) as StatKey[];

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const round = (value: number) => Math.round(value * 100) / 100;

export function cooldownCap(passives: readonly ItemPassive[]): number {
  // These caps are part of the engine's snapshot model.
  return passives.some((passive) => passive.tags.includes("cooldown_cap")) ? .50 : .40;
}

export function midBuildStats(archetype: ArchetypeDefinition): Stats {
  const stats: Stats = {};
  for (const key of STAT_KEYS) {
    const weight = archetype.statWeights[key] ?? 0;
    stats[key] = STAT_BUDGETS[key] * weight * (key === "cooldownReduction" ? .85 : 1.65);
  }
  return stats;
}

export function addStats(first: Stats, second: Stats): Stats {
  const total = { ...first };
  for (const key of STAT_KEYS) {
    if (second[key] !== undefined) total[key] = (total[key] ?? 0) + second[key];
  }
  return total;
}

export function resolveAdaptive(stats: Stats, character: CharacterData, archetype: ArchetypeDefinition): Stats {
  const { adaptiveForce = 0, ...resolved } = stats;
  if (adaptiveForce) {
    if (usesSkillAmp(character, archetype)) resolved.skillAmp = (resolved.skillAmp ?? 0) + 2 * adaptiveForce;
    else resolved.attackPower = (resolved.attackPower ?? 0) + adaptiveForce;
  }
  return resolved;
}

export function simulateCombat(
  character: CharacterData,
  archetype: ArchetypeDefinition,
  stats: Stats,
  passives: readonly ItemPassive[] = [],
  ranks: Partial<Record<SkillKey, number>> = {},
) {
  stats = resolveAdaptive(stats, character, archetype);
  const { baseStats } = character;
  const targetMaxHp = 3000; // fixed comparison target, half health for current-HP effects
  const attackPower = baseStats.attackPower + 17 * baseStats.attackPowerPerLevel + (stats.attackPower ?? 0);
  const hp = baseStats.maxHp + 17 * baseStats.hpPerLevel + (stats.maxHp ?? 0);
  const defense = baseStats.defense + 17 * baseStats.defensePerLevel + (stats.defense ?? 0);
  const mastery = character.weaponProfiles?.[character.defaultWeapon];
  const masteryLevel = 18; // fixed comparison point, independent of character XP in a match
  const skillAmp = (stats.skillAmp ?? 0) * (1 + (stats.skillAmpRatio ?? 0) +
    masteryLevel * (mastery?.skillAmpRatio ?? 0));
  const cdr = clamp(stats.cooldownReduction ?? 0, 0, cooldownCap(passives));
  const duration = Math.max(1, archetype.fightDurationSec);
  const rotations = Math.max(1, archetype.skillRotations);
  const ultimate = character.skills.find(s => s.key === "R");
  const attackSpeedRatio = (stats.attackSpeedRatio ?? 0) + masteryLevel * (mastery?.attackSpeedRatio ?? 0) +
    rankValue(ultimate?.attackSpeedBuff ?? [], ranks.R ?? 3);
  const weaponSpeed = character.weaponAttackSpeed?.[character.defaultWeapon] ?? 0;
  const attackSpeed = Math.max(.1, (baseStats.attackSpeed + weaponSpeed) * (1 + attackSpeedRatio));
  const targetDefense = Math.max(0, 105 * (1 - (stats.penetrationDefenseRatio ?? 0)) -
    (stats.penetrationDefense ?? 0));
  const damageMultiplier = 100 / (100 + targetDefense);
  const crit = clamp(stats.criticalStrikeChance ?? 0, 0, 1);
  const basicDamage = attackPower * (1 + masteryLevel * (mastery?.basicAttackAmp ?? 0)) *
    (1 + (.65 + (stats.criticalDamage ?? 0)) * crit) * damageMultiplier;
  const weaveRate = Math.max(0, archetype.aaPerRotation) * rotations / duration;
  const attackCount = duration * Math.min(attackSpeed, weaveRate * (1 + attackSpeedRatio));
  const passivePower = new Map<string, number>();
  for (const passive of passives) {
    for (const tag of new Set(passive.tags)) {
      passivePower.set(tag, (passivePower.get(tag) ?? 0) + passive.powerValue / 10);
    }
  }
  const power = (tag: string) => passivePower.get(tag) ?? 0;
  const onHit = basicDamage * (.16 * power("on_hit") + .11 * power("fervor"));
  const burstDamage = 1 + .09 * power("burst_amp");
  const skillResults = character.skills.map((skill) => {
    const rank = ranks[skill.key] ?? (skill.key === "R" || skill.key === "P" ? 3 : 5);
    const cooldown = rankValue(skill.cooldown, rank) * (skill.fixedCooldown ? 1 : 1 - cdr) *
      (skill.key === "R" ? 1 - (stats.ultimateCdr ?? 0) : 1);
    const isAttackPassive = skill.key === "P" && cooldown <= 0 && skill.attackSpeedSynergy > 0;
    // Fractional recasts account for timing uncertainty around the end of the fight.
    const recasts = cooldown > 0 ? duration / cooldown : rotations - 1;
    // Dogfight triggers once per stack cycle. W primes the opening proc.
    const castCount = skill.stacksByRank ? 1 + (attackCount + rotations * 2) / rankValue(skill.stacksByRank, rank) :
      isAttackPassive ? attackCount : 1 + Math.min(rotations - .6, recasts) *
      (skill.key === "R" ? .3 : .75);
    const extraHits = skill.extraHitPerAttackSpeed ? Math.floor((attackSpeedRatio + 1e-9) / skill.extraHitPerAttackSpeed) : 0;
    const hits = Math.min(skill.maxHits ?? Infinity, Math.max(1, skill.hitCount + extraHits));
    const ampCoeff = skill.skillAmpByRank ? rankValue(skill.skillAmpByRank, rank) : skill.skillAmpCoeff;
    const adCoeff = skill.attackPowerByRank ? rankValue(skill.attackPowerByRank, rank) : skill.attackPowerCoeff;
    const ad = skill.bonusAdOnly ? stats.attackPower ?? 0 : attackPower;
    const targetScaling = (skill.targetMaxHpCoeff ?? 0) +
      (skill.targetCurrentHpByRank ? .5 * rankValue(skill.targetCurrentHpByRank, rank) : 0);
    const attackCoeff = skill.basicAttackByWeapon?.[character.defaultWeapon] ?? skill.basicAttackCoeff ?? 0;
    const extra = skill.followUp;
    const followUp = extra ? rankValue(extra.base, rank) + (extra.bonusAd ?? 0) * (stats.attackPower ?? 0) +
      (extra.skillAmp ?? 0) * skillAmp : 0;
    const damage = (rankValue(skill.baseDamage, rank) + ampCoeff * skillAmp + adCoeff * ad +
      skill.maxHpCoeff * hp + targetScaling * targetMaxHp) * hits * damageMultiplier * burstDamage +
      followUp * damageMultiplier * burstDamage + attackCoeff * basicDamage;
    const effect = skill.protection;
    const protectionBase = effect ?
      rankValue(effect.base ?? [], rank) + hp * rankValue(effect.maxHpByRank ?? [], rank) +
        skillAmp * (effect.skillAmp ?? 0) + attackPower * (effect.attackPower ?? 0) + hp * .5 * (effect.missingHp ?? 0) +
        damage * (effect.damageDealt ?? 0)
      : 0;
    const protection = protectionBase * (1 + .2 * power("shield_boost") + (stats.healingRatio ?? 0)) *
      Math.min(castCount, 3) * (effect?.ticks ?? 1);
    const defenseGain = (rankValue(skill.defenseBuff ?? [], rank) + Math.floor(defense * (skill.defenseCoeff ?? 0))) *
      Math.min(1, (skill.defenseDuration ?? 0) * castCount / duration);
    return {
      key: skill.key,
      comboDamage: damage * (isAttackPassive ? Math.min(1, attackCount) : 1),
      damage: damage * castCount,
      protection, defenseGain,
      control: (skill.ccType === "hard" ? 1 : skill.hasCc ? .35 : 0) * castCount * (1 + rank * .07),
    };
  });

  // Compare a single opening weave, independently of the sustained fight length.
  const openingAttacks = Math.min(attackCount, archetype.aaPerRotation, 1);
  const damageAtStart = basicDamage * openingAttacks;
  const dot = passives.find(p => p.corruption)?.corruption;
  const corruption = dot ? targetMaxHp * (dot.base + dot.amp * skillAmp) * dot.seconds * damageMultiplier : 0;
  const skillProc = skillResults.some((skill) => skill.key !== "P" && skill.damage > 0)
    ? skillAmp * .27 * power("curse") + corruption + 24 * power("smite") : 0;
  const intent = attackCount > 0 ? (.27 * attackPower + .20 * skillAmp) *
    power("intent") * damageMultiplier : 0;
  const radiance = character.rangeType === "melee" ? 10 * power("radiance") : 0;
  const totalDamage = (basicDamage + onHit) * attackCount +
    skillResults.reduce((sum, skill) => sum + skill.damage, 0) +
    (skillProc + intent) * rotations + radiance * duration;
  const protection = skillResults.reduce((sum, skill) => sum + skill.protection, 0);
  const recovery = totalDamage * clamp((stats.lifeSteal ?? 0) + .025 * power("sustain_drain"), 0, .45)
    + basicDamage * attackCount * (stats.basicLifeSteal ?? 0)
    + hp * .004 * duration * (stats.hpRegenRatio ?? 0);
  return {
    comboDamage: damageAtStart + onHit * openingAttacks +
      skillResults.reduce((sum, skill) => sum + skill.comboDamage, 0) + skillProc + intent,
    sustainedDps: totalDamage / duration,
    effectiveHp: (hp + protection + recovery) * (1 + Math.max(0, defense + skillResults.reduce(
      (sum, skill) => sum + skill.defenseGain, 0)) / 100),
    skillResults,
  };
}

export function rankValue(values: SkillScaling["baseDamage"], rank: number): number {
  return values[Math.min(rank - 1, values.length - 1)] ?? 0;
}
