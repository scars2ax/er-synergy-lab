import { clamp, midBuildStats, rankValue, round, simulateCombat, STAT_KEYS } from "./combat";
import type { Stats } from "./combat";
import { STAT_LABELS_KO, TRAIT_GROUP_META } from "./labels";
import type {
  ArchetypeDefinition, CharacterData, ItemPassive, RankedTrait, SkillKey, SkillRecommendation,
  TraitData, TraitGroup, TraitRecommendation,
} from "./types";

const BASIC_SKILLS = ["Q", "W", "E"] as const;

export function recommendSkills(
  character: CharacterData,
  archetype: ArchetypeDefinition,
  stats: Stats = midBuildStats(archetype),
  passives: readonly ItemPassive[] = [],
): SkillRecommendation {
  const combat = simulateCombat(character, archetype, stats, passives);
  const utilityWeight = { burst: .18, sustained: .4, bruiser: .75, utility: 1.3, aa_dps: .32 }[archetype.combatStyle];
  const burstWeight = archetype.combatStyle === "burst" ? .72 : .28;
  const impact = (skill: (typeof combat.skillResults)[number]) =>
    skill.comboDamage * burstWeight + skill.damage / Math.max(1, archetype.skillRotations) * (1 - burstWeight) +
    utilityWeight * (skill.protection / Math.max(1, archetype.skillRotations) + 45 * skill.control);
  const skills = character.skills.map((skill, index) => {
    const current = combat.skillResults[index];
    const atRankOne = simulateCombat(character, archetype, stats, passives, { [skill.key]: 1 }).skillResults[index];
    const marginal = Math.max(0, impact(current) - impact(atRankOne));
    const cooldownDrop = Math.max(0, rankValue(skill.cooldown, 1) - rankValue(skill.cooldown, 5));
    const resetValue = skill.isAutoAttackResetOrBuff ? skill.attackSpeedSynergy * archetype.aaPerRotation : 0;
    const sustainedWeave = resetValue * (archetype.statWeights.attackSpeedRatio ?? 0);
    const priority = marginal * (1 + .23 * sustainedWeave) + cooldownDrop * (5 + 12 * utilityWeight);
    let reasonKo = `1랭크 대비 ${skill.key === "R" || skill.key === "P" ? 3 : 5}랭크 전투 기여 +${Math.round(marginal)}점`;
    if (skill.skillAmpCoeff) reasonKo += ` · 스증 ${round(skill.skillAmpCoeff * 100)}%`;
    if (skill.maxHpCoeff) reasonKo += ` · 최대 체력 ${round(skill.maxHpCoeff * 100)}%`;
    if (skill.attackPowerCoeff) reasonKo += ` · ${skill.bonusAdOnly ? "추가 " : ""}공격력 ${round(skill.attackPowerCoeff * 100)}%`;
    if (sustainedWeave > 1) reasonKo += " · 강화 평타 연계";
    if (skill.hasShieldOrHeal && utilityWeight >= .7) reasonKo += " · 보호막·회복 활용";
    else if (skill.hasCc && utilityWeight >= .7) reasonKo += " · 군중 제어 활용";
    if (cooldownDrop > 0) reasonKo += ` · 기본 쿨다운 -${round(cooldownDrop)}초`;
    return { skill, priority, reasonKo, contribution: Math.max(0, impact(current)) };
  });
  const priorities = new Map(skills.map(({ skill, priority }) => [skill.key, priority]));
  const orderedBasics = [...BASIC_SKILLS].sort((a, b) => (priorities.get(b) ?? 0) - (priorities.get(a) ?? 0));
  const fullOrder18: SkillKey[] = [];
  const ranks: Record<SkillKey, number> = { P: 1, Q: 0, W: 0, E: 0, R: 0 };
  for (let level = 1; level <= 18; level++) {
    const basicCap = Math.min(5, Math.ceil(level / 2));
    // P starts at rank one. Spend its two upgrade points at levels five and nine.
    const key = level === 6 || level === 11 || level === 16 ? "R" :
      level === 5 || level === 9 ? "P" :
      (level < 5 ? orderedBasics.find((basic) => ranks[basic] === 0) : undefined) ??
        orderedBasics.find((basic) => ranks[basic] < basicCap)!;
    ranks[key]++;
    fullOrder18.push(key);
  }
  const total = skills.reduce((sum, skill) => sum + skill.contribution, 0);
  const skillBreakdowns = skills.map(({ skill, contribution, reasonKo }) => ({
    key: skill.key, nameKo: skill.nameKo, iconUrl: skill.iconUrl,
    contributionPct: total > 0 ? round(100 * contribution / total) : 0,
    reasonKo,
  }));
  const masterOrder: SkillKey[] = ["R", ...orderedBasics];
  return {
    masterOrder, fullOrder18, skillBreakdowns,
    summaryKo: `${archetype.nameKo}: ${masterOrder.join(" → ")} 순으로 강화합니다.`,
  };
}

export function recommendTraits(
  traits: readonly TraitData[],
  character: CharacterData,
  archetype: ArchetypeDefinition,
  activePassives: readonly ItemPassive[] = [],
): TraitRecommendation {
  const activeTags = new Set(activePassives.flatMap((passive) => passive.tags));
  const preferredTags = new Set(archetype.preferredTraitTags);
  const ranked: RankedTrait[] = traits.map((trait) => {
    const tags = new Set(trait.playstyleTags);
    const matchingTags = [...tags].filter((tag) => preferredTags.has(tag));
    const statFit = STAT_KEYS.filter(key => key !== "adaptiveForce").map((key) => ({
      key, weight: (trait.statAffinities[key] ?? 0) * (archetype.statWeights[key] ?? 0),
    })).sort((a, b) => b.weight - a.weight);
    const activeSynergies = [...new Set(trait.passiveSynergies)].filter((tag) => activeTags.has(tag));
    const preferredPassives = [...new Set(trait.passiveSynergies)].reduce(
      (sum, tag) => sum + (archetype.passiveTagWeights[tag] ?? 0), 0,
    );
    const rangeMatch = tags.has(character.rangeType);
    const rangeMismatch = !rangeMatch && (tags.has("melee") || tags.has("ranged"));
    const score = round(clamp(
      20 + 29 * (statFit[0].weight + .45 * statFit[1].weight + .2 * statFit[2].weight) +
      11 * Math.min(3, matchingTags.length) + 8 * Math.min(2, activeSynergies.length) +
      5 * Math.min(2, preferredPassives) + (rangeMatch ? 8 : rangeMismatch ? -15 : 0) +
      (tags.has(archetype.combatStyle) && !preferredTags.has(archetype.combatStyle) ? 6 : 0), 0, 100));
    const reasons = [];
    if (statFit[0].weight > 0) reasons.push(`${STAT_LABELS_KO[statFit[0].key]} 활용`);
    if (matchingTags.length) reasons.push(`${archetype.shortLabelKo} 전투 방식과 일치`);
    if (activeSynergies.length) {
      const names = activePassives.filter((passive) => passive.tags.some((tag) => activeSynergies.includes(tag)))
        .map((passive) => passive.nameKo);
      reasons.push(`${[...new Set(names)].join(" · ")} 연계`);
    }
    if (rangeMatch) reasons.push(character.rangeType === "melee" ? "근접 전투에 적합" : "원거리 전투에 적합");
    return { trait, score, reasonKo: reasons.slice(0, 3).join(" · ") || "직접 시너지가 적습니다." };
  }).sort((a, b) => b.score - a.score || a.trait.code - b.trait.code);

  const [core, ...alternativeCores] = ranked.filter(({ trait }) => trait.tier === "Core");
  if (!core) throw new Error("특성 추천에는 핵심 특성이 하나 이상 필요합니다.");
  const primaryGroup = core.trait.group;
  const subs = ranked.filter(({ trait }) => trait.tier !== "Core");
  const primarySubs = (["Sub1", "Sub2"] as const).flatMap((tier) =>
    subs.find(({ trait }) => trait.group === primaryGroup && trait.tier === tier) ?? [],
  );
  const secondaryOptions = (Object.keys(TRAIT_GROUP_META) as TraitGroup[])
    .filter((group) => group !== primaryGroup)
    .map((group) => {
      const picks = subs.filter(({ trait }) => trait.group === group).slice(0, 2);
      return { group, picks, score: picks.reduce((sum, pick) => sum + pick.score, 0) };
    })
    .sort((a, b) => b.picks.length - a.picks.length || b.score - a.score);
  const { group: secondaryGroup, picks: secondarySubs } = secondaryOptions[0];
  return {
    primaryGroup, secondaryGroup, core, primarySubs, secondarySubs, alternativeCores: alternativeCores.slice(0, 3),
    summaryKo: `${core.trait.nameKo} (${TRAIT_GROUP_META[primaryGroup].labelKo}) · ${core.reasonKo} 부특성: ${TRAIT_GROUP_META[secondaryGroup].labelKo}`,
  };
}
