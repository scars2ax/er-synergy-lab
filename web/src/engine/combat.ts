import type { ArchetypeDefinition, CharacterData, ItemPassive, SkillKey, SkillScaling, StatKey } from "./types";

export type Stats = Partial<Record<StatKey, number>>;
export const STAT_BUDGETS: Record<StatKey, number> = {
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

export function simulateCombat(
  character: CharacterData,
  archetype: ArchetypeDefinition,
  stats: Stats,
  passives: readonly ItemPassive[] = [],
  ranks: Partial<Record<SkillKey, number>> = {},
) {
  const { baseStats } = character;
  const attackPower = baseStats.attackPower + 15 * baseStats.attackPowerPerLevel + (stats.attackPower ?? 0);
  const hp = baseStats.maxHp + 15 * baseStats.hpPerLevel + (stats.maxHp ?? 0);
  const defense = baseStats.defense + 15 * baseStats.defensePerLevel + (stats.defense ?? 0);
  const skillAmp = (stats.skillAmp ?? 0) * (1 + (stats.skillAmpRatio ?? 0));
  const cdr = clamp(stats.cooldownReduction ?? 0, 0, cooldownCap(passives));
  const duration = Math.max(1, archetype.fightDurationSec);
  const rotations = Math.max(1, archetype.skillRotations);
  const attackSpeedRatio = stats.attackSpeedRatio ?? 0;
  const attackSpeed = Math.max(.1, baseStats.attackSpeed * (1 + attackSpeedRatio));
  const targetDefense = Math.max(0, 105 * (1 - (stats.penetrationDefenseRatio ?? 0)) -
    (stats.penetrationDefense ?? 0));
  const damageMultiplier = 100 / (100 + targetDefense);
  const crit = clamp(stats.criticalStrikeChance ?? 0, 0, 1);
  const basicDamage = attackPower * (1 + .65 * crit) * damageMultiplier;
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
    const cooldown = rankValue(skill.cooldown, rank) * (1 - cdr);
    const isAttackPassive = skill.key === "P" && cooldown <= 0 &&
      (skill.isAutoAttackResetOrBuff || skill.attackSpeedSynergy > 0);
    // Fractional recasts account for timing uncertainty around the end of the fight.
    const recasts = cooldown > 0 ? duration / cooldown : rotations - 1;
    const castCount = isAttackPassive ? attackCount : 1 + Math.min(rotations - .6, recasts) *
      (skill.key === "R" ? .3 : .75);
    const attackUptime = attackCount / duration;
    const attackSynergy = 1 + skill.attackSpeedSynergy * Math.max(0, attackSpeedRatio) *
      Math.min(1.5, attackUptime + .35);
    const hits = Math.max(1, skill.hitCount);
    const damage = (rankValue(skill.baseDamage, rank) + skill.skillAmpCoeff * skillAmp +
      skill.attackPowerCoeff * attackPower + skill.maxHpCoeff * hp) * hits *
      attackSynergy * damageMultiplier * burstDamage;
    const resetAttacks = skill.key !== "P" && skill.isAutoAttackResetOrBuff
      ? Math.min(1, attackUptime) * (.3 + .45 * skill.attackSpeedSynergy)
      : 0;
    const resetDamage = resetAttacks * (basicDamage + onHit);
    // The schema exposes shield/heal presence only, so use a rank-sensitive utility proxy.
    const protection = skill.hasShieldOrHeal ? (hp * .012 + skillAmp * .24 + 9 * rank) *
      (1 + .2 * power("shield_boost")) * Math.min(castCount, 3) : 0;
    return {
      key: skill.key,
      comboDamage: (damage + resetDamage) * (isAttackPassive ? Math.min(1, attackCount) : 1),
      damage: (damage + resetDamage) * castCount,
      protection,
      control: skill.hasCc ? castCount * (1 + rank * .07) : 0,
    };
  });

  const damageAtStart = basicDamage * Math.min(attackCount, archetype.aaPerRotation);
  const skillProc = skillResults.some((skill) => skill.key !== "P" && skill.damage > 0)
    ? skillAmp * (.27 * power("curse") + .19 * power("corruption")) +
      hp * .008 * power("corruption") + 24 * power("smite") : 0;
  const intent = attackCount > 0 ? (.27 * attackPower + .20 * skillAmp) *
    power("intent") * damageMultiplier : 0;
  const radiance = character.rangeType === "melee" ? 10 * power("radiance") : 0;
  const totalDamage = (basicDamage + onHit) * attackCount +
    skillResults.reduce((sum, skill) => sum + skill.damage, 0) +
    (skillProc + intent) * rotations + radiance * duration;
  const protection = skillResults.reduce((sum, skill) => sum + skill.protection, 0);
  const recovery = totalDamage * clamp((stats.lifeSteal ?? 0) + .025 * power("sustain_drain"), 0, .45)
    + hp * .004 * duration * (stats.hpRegenRatio ?? 0);
  return {
    comboDamage: damageAtStart + onHit * Math.min(attackCount, archetype.aaPerRotation) +
      skillResults.reduce((sum, skill) => sum + skill.comboDamage, 0) + skillProc + intent,
    sustainedDps: totalDamage / duration,
    effectiveHp: (hp + protection + recovery) * (1 + Math.max(0, defense) / 100),
    skillResults,
  };
}

export function rankValue(values: SkillScaling["baseDamage"], rank: number): number {
  return values[Math.min(rank - 1, values.length - 1)] ?? 0;
}
