import type { ArchetypeDefinition, CharacterData, StatKey } from "./types";

export const ARCHETYPE_PRESETS: ArchetypeDefinition[] = [
  {
    id: "hp_amp_bruiser", nameKo: "체력+스증 브루저", shortLabelKo: "체력스증",
    taglineKo: "체력 계수와 보호막을 살려 전선을 유지합니다.", badgeColor: "#34d399",
    combatStyle: "bruiser", fightDurationSec: 11, aaPerRotation: 4, skillRotations: 2,
    statWeights: { maxHp: 1, skillAmp: 1, defense: .4, cooldownReduction: .55,
      skillAmpRatio: .36, tenacity: .42, lifeSteal: .36, attackSpeedRatio: .17 },
    passiveTagWeights: { on_hit: .95, corruption: 1.4, cc_enhance: 1, shield_boost: .65,
      healing_reduction: .55, thorns: .55 },
    preferredTraitTags: ["bruiser", "tank", "cc", "shield", "melee"],
  },
  {
    id: "full_skill_amp", nameKo: "풀스증 누킹", shortLabelKo: "풀스증",
    taglineKo: "스킬 증폭과 방어 관통을 한 콤보에 집중합니다.", badgeColor: "#c084fc",
    combatStyle: "burst", fightDurationSec: 4, aaPerRotation: 1, skillRotations: 1,
    statWeights: { skillAmp: 1, skillAmpRatio: 1, penetrationDefense: .91,
      penetrationDefenseRatio: .95, cooldownReduction: .61, attackPower: .23,
      maxHp: .09, defense: .07, attackSpeedRatio: .05 },
    passiveTagWeights: { burst_amp: 1, curse: 1, intent: .9, corruption: .7, smite: .92 },
    preferredTraitTags: ["burst", "full_amp", "skill_amp", "penetration"],
  },
  {
    id: "as_skill_amp", nameKo: "공속스증 지속딜", shortLabelKo: "공속스증",
    taglineKo: "스킬 사이에 강화 평타를 넣어 지속 피해를 높입니다.", badgeColor: "#fbbf24",
    combatStyle: "sustained", fightDurationSec: 15, aaPerRotation: 8, skillRotations: 3,
    statWeights: { attackSpeedRatio: 1, skillAmp: .88, skillAmpRatio: .56,
      cooldownReduction: .63, lifeSteal: .66, attackPower: .42, moveSpeed: .39,
      maxHp: .23, penetrationDefense: .34 },
    passiveTagWeights: { on_hit: 1, fervor: 1, swift_strides: .94, intent: .83,
      sustain_drain: .64, corruption: .48 },
    preferredTraitTags: ["as_amp", "sustained", "on_hit", "attack_speed", "fervor", "swift_strides"],
  },
  {
    id: "cdr_utility", nameKo: "쿨감 극대화 유틸", shortLabelKo: "쿨감유틸",
    taglineKo: "짧은 재사용 대기시간으로 보호와 군중 제어를 반복합니다.", badgeColor: "#38bdf8",
    combatStyle: "utility", fightDurationSec: 13, aaPerRotation: 2, skillRotations: 3,
    statWeights: { cooldownReduction: 1, moveSpeed: .82, maxHp: .74, tenacity: .78,
      defense: .56, skillAmp: .42, hpRegenRatio: .33 },
    passiveTagWeights: { cooldown_cap: 1, shield_boost: .97, cc_enhance: .97,
      swift_strides: .74, healing_reduction: .71 },
    preferredTraitTags: ["cdr", "utility", "cc", "shield", "tank"],
  },
  {
    id: "crit_aa", nameKo: "치명타 평타 DPS", shortLabelKo: "치명 평타",
    taglineKo: "공격력과 치명타를 빠른 기본 공격으로 누적합니다.", badgeColor: "#fb7185",
    combatStyle: "aa_dps", fightDurationSec: 12, aaPerRotation: 9, skillRotations: 2,
    statWeights: { attackPower: .95, attackSpeedRatio: 1, criticalStrikeChance: 1,
      lifeSteal: .64, penetrationDefense: .57, penetrationDefenseRatio: .63, attackRange: .43 },
    passiveTagWeights: { fervor: 1, swift_strides: .86, on_hit: .79, intent: .61, sustain_drain: .54 },
    preferredTraitTags: ["crit", "aa_dps", "attack_speed", "sustained", "on_hit"],
  },
  {
    id: "pen_assassin", nameKo: "방관/고정딜 암살", shortLabelKo: "방관암살",
    taglineKo: "방어 관통과 기동력으로 짧은 교전에서 마무리합니다.", badgeColor: "#f97316",
    combatStyle: "burst", fightDurationSec: 5, aaPerRotation: 3, skillRotations: 1,
    statWeights: { attackPower: 1, penetrationDefense: 1, penetrationDefenseRatio: 1,
      moveSpeed: .75, skillAmp: .46, cooldownReduction: .45, attackSpeedRatio: .31 },
    passiveTagWeights: { burst_amp: 1, smite: 1, curse: .71, intent: .76, swift_strides: .64 },
    preferredTraitTags: ["burst", "penetration", "assassin", "mobility"],
  },
  {
    id: "sustain_fighter", nameKo: "흡혈 지속전투", shortLabelKo: "흡혈전투",
    taglineKo: "흡혈과 체력을 바탕으로 긴 교전에서 버팁니다.", badgeColor: "#2dd4bf",
    combatStyle: "sustained", fightDurationSec: 16, aaPerRotation: 7, skillRotations: 3,
    statWeights: { lifeSteal: 1, maxHp: .9, attackPower: .76, skillAmp: .7,
      attackSpeedRatio: .72, defense: .56, hpRegenRatio: .54, cooldownReduction: .44 },
    passiveTagWeights: { sustain_drain: 1, fervor: .94, on_hit: .72, radiance: .68,
      healing_reduction: .63, shield_boost: .61 },
    preferredTraitTags: ["sustained", "sustain", "lifesteal", "bruiser", "melee"],
  },
  {
    id: "pure_tank", nameKo: "퓨어 탱커", shortLabelKo: "퓨어 탱커",
    taglineKo: "최대 체력과 방어력, 보호막을 우선해 아군을 지킵니다.", badgeColor: "#60a5fa",
    combatStyle: "bruiser", fightDurationSec: 14, aaPerRotation: 3, skillRotations: 3,
    statWeights: { maxHp: 1, defense: 1, tenacity: .9, cooldownReduction: .65, hpRegenRatio: .42 },
    passiveTagWeights: { radiance: 1, thorns: 1, shield_boost: 1, cc_enhance: .9 },
    preferredTraitTags: ["tank", "shield", "cc"],
  },
];

export function scalingProfile(character: CharacterData) {
  const hasAdScaling = character.skills.some(s => s.attackPowerCoeff > 0 || (s.protection?.attackPower ?? 0) > 0);
  const hasHpScaling = character.skills.some(s => s.maxHpCoeff > 0 || (s.protection?.missingHp ?? 0) > 0 ||
    s.protection?.maxHpByRank?.some(v => v > 0));
  const hasAmpScaling = character.skills.some(s => s.skillAmpCoeff > 0 || (s.protection?.skillAmp ?? 0) > 0);
  return { hasAdScaling, hasHpScaling, hasAmpScaling, isPureSkillAmp: hasAmpScaling && !hasAdScaling };
}

export function usesSkillAmp(character: CharacterData, archetype: ArchetypeDefinition): boolean {
  if (character.weaponProfiles?.[character.defaultWeapon]?.basicAttackAmp || !scalingProfile(character).hasAmpScaling)
    return false;
  switch (archetype.id) {
    case "hp_amp_bruiser": case "full_skill_amp": case "as_skill_amp": case "cdr_utility": return true;
    case "crit_aa": case "pen_assassin": return false;
    default: {
      const profile = scalingProfile(character);
      return profile.isPureSkillAmp || (profile.hasAmpScaling &&
        (archetype.statWeights.skillAmp ?? 0) > (archetype.statWeights.attackPower ?? 0));
    }
  }
}

export function specialize(character: CharacterData, archetype: ArchetypeDefinition): ArchetypeDefinition {
  const statWeights = { ...archetype.statWeights };
  const profile = scalingProfile(character);
  if (usesSkillAmp(character, archetype)) {
    if (!profile.hasAdScaling) statWeights.attackPower = 0;
  } else if (!profile.hasAmpScaling || character.weaponProfiles?.[character.defaultWeapon]?.basicAttackAmp) {
    // Keep all comparison slots available without suggesting an amp build on a basic-attack weapon.
    statWeights.attackPower = Math.max(statWeights.attackPower ?? 0, statWeights.skillAmp ?? 0);
    statWeights.skillAmp = statWeights.skillAmpRatio = 0;
    const variants: Partial<Record<ArchetypeDefinition["id"], [string, string]>> = {
      hp_amp_bruiser: ["체력·공격력", "최대 체력과 공격력으로 교전을 이어갑니다."],
      full_skill_amp: ["공격력 누킹", "공격력과 관통으로 스킬의 순간 피해를 높입니다."],
      as_skill_amp: ["공속·공격력", "공격 속도와 공격력으로 연속 기본 공격을 강화합니다."],
    };
    const physical = variants[archetype.id];
    if (physical) return { ...archetype, nameKo: physical[0], shortLabelKo: physical[0], taglineKo: physical[1],
      preferredTraitTags: archetype.preferredTraitTags.filter(t => t !== "full_amp" && t !== "skill_amp"), statWeights };
  }
  return { ...archetype, statWeights };
}

export function getCharacterArchetypes(character: CharacterData, weapon = character.defaultWeapon): ArchetypeDefinition[] {
  const equipped = { ...character, defaultWeapon: weapon };
  const defaultId = character.weaponProfiles?.[weapon]?.defaultPreset ??
    character.recommendedArchetypes.find(a => a.isMetaDefault)?.archetypeId;
  const presets = new Map<string, ArchetypeDefinition>(
    ARCHETYPE_PRESETS.map((preset) => [preset.id, preset]),
  );
  const featured = character.recommendedArchetypes.flatMap((override) => {
    const preset = presets.get(override.archetypeId);
    if (!preset) return [];
    presets.delete(preset.id);
    return [{
      ...preset,
      nameKo: override.labelKo,
      shortLabelKo: override.labelKo,
      taglineKo: override.taglineKo,
      isMetaDefault: override.isMetaDefault ?? preset.isMetaDefault,
      statWeights: { ...preset.statWeights, ...override.statWeightOverrides },
      passiveTagWeights: { ...preset.passiveTagWeights, ...override.passiveTagBoosts },
    }];
  });
  return [...featured, ...presets.values()]
    .map(a => specialize(equipped, mergeCustomWeights({ ...a, isMetaDefault: a.id === defaultId })))
    .sort((a,b) => Number(b.isMetaDefault) - Number(a.isMetaDefault));
}

export function mergeCustomWeights(
  archetype: ArchetypeDefinition,
  customWeights?: Partial<Record<StatKey, number>>,
): ArchetypeDefinition {
  const statWeights = { ...archetype.statWeights };
  for (const key of Object.keys(statWeights) as StatKey[]) {
    const weight = statWeights[key] ?? 0;
    statWeights[key] = Number.isFinite(weight) ? Math.min(1, Math.max(0, weight)) : 0;
  }
  // The UI sends normalized values. Also accept raw 0–100 slider maps.
  const scale = Object.values(customWeights ?? {}).some((value) => Number.isFinite(value) && Math.abs(value) > 1)
    ? 100 : 1;
  for (const key of Object.keys(customWeights ?? {}) as StatKey[]) {
    const slider = customWeights?.[key];
    if (slider !== undefined && Number.isFinite(slider)) {
      statWeights[key] = Math.min(1, Math.max(0, slider / scale));
    }
  }
  return { ...archetype, statWeights };
}
