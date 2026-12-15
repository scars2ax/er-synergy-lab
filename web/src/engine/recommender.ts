import { scalingProfile, usesSkillAmp } from "./archetypes";
import { midBuildStats, rankValue, round, simulateCombat, STAT_KEYS } from "./combat";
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
    utilityWeight * (skill.protection / Math.max(1, archetype.skillRotations) + 45 * skill.control + 20 * skill.defenseGain);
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
    if (skill.followUp) {
      const extra = skill.followUp;
      reasonKo += ` · ${extra.nameKo} 포함`;
      if (extra.bonusAd) reasonKo += ` (추가 공격력 ${round(100 * extra.bonusAd)}%)`;
      if (extra.skillAmp) reasonKo += ` (스증 ${round(100 * extra.skillAmp)}%)`;
    }
    if (skill.defenseCoeff) reasonKo += ` · 방어력 ${round(skill.defenseCoeff * 100)}% 추가`;
    if (skill.targetMaxHpCoeff) reasonKo += ` · 대상 최대 체력 ${round(skill.targetMaxHpCoeff * 100)}%`;
    if (skill.targetCurrentHpByRank) reasonKo += ` · 대상 현재 체력 ${round(rankValue(skill.targetCurrentHpByRank, 5) * 100)}%`;
    if (sustainedWeave > 1) reasonKo += " · 강화 평타 연계";
    if (skill.hasShieldOrHeal && utilityWeight >= .7) reasonKo += " · 보호막·회복 활용";
    else if (skill.hasCc && utilityWeight >= .7) reasonKo += " · 군중 제어 활용";
    if (cooldownDrop > 0) reasonKo += ` · 기본 쿨다운 -${round(cooldownDrop)}초`;
    return { skill, priority, reasonKo, contribution: Math.max(0, impact(current)) };
  });
  const priorities = new Map(skills.map(({ skill, priority }) => [skill.key, priority]));
  // Only the explicit attack-weave experiment prioritizes an empowered basic over the ranked route.
  const empower = character.skills.find(s => s.isAutoAttackResetOrBuff && s.attackSpeedSynergy > 0 &&
    s.key !== "R" && s.key !== "P");
  const prioritizeWeave = archetype.id === "as_skill_amp" && !!empower;
  const orderedBasics = [...BASIC_SKILLS].sort((a, b) => prioritizeWeave && a === empower?.key ? -1 :
    prioritizeWeave && b === empower?.key ? 1 : (priorities.get(b) ?? 0) - (priorities.get(a) ?? 0));
  const observed = character.weaponProfiles?.[character.defaultWeapon]?.skillOrder;
  const useObserved = observed?.length === 15 && !prioritizeWeave;
  const fullOrder18: SkillKey[] = [];
  const ranks: Record<SkillKey, number> = { P: 1, Q: 0, W: 0, E: 0, R: 0 };
  for (let level = 1; level <= 18; level++) {
    const basicCap = Math.min(5, Math.ceil(level / 2));
    // For unobserved routes P starts at rank one and upgrades at levels five and nine.
    const key = useObserved && level <= 15 ? observed[level - 1] as SkillKey :
      level === 6 || level === 11 || level === 16 ? "R" :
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
  const lastPoint = (k: SkillKey) => fullOrder18.includes(k) ? fullOrder18.lastIndexOf(k) : Infinity;
  const rankedOrder: SkillKey[] = ["P", ...BASIC_SKILLS];
  const masterOrder: SkillKey[] = ["R", ...(useObserved
    ? rankedOrder.sort((a,b) => lastPoint(a) - lastPoint(b)) : orderedBasics)];
  return {
    masterOrder, fullOrder18, skillBreakdowns,
    summaryKo: `${useObserved ? "13.3 무기별 랭크 1~15레벨 반영" : archetype.nameKo} · ${masterOrder.join(" → ")}`,
  };
}

// Eligibility precedes scoring. No amount of tag affinity can supply a missing trigger.
function traitMechanics(character: CharacterData, archetype: ArchetypeDefinition) {
  const { skills, combatProfile } = character;
  const hard = skills.filter(s => s.ccType === "hard");
  const basics = hard.filter(s => s.key !== "P" && s.key !== "R");
  const basicHardCcCount = basics.length;
  const ultHardCcCount = hard.filter(s => s.key === "R").length;
  const trigger = basicHardCcCount ? "basic" : ultHardCcCount ? "ultimate" : "none";
  const reliableCc = trigger === "basic" && basics.some(s => !s.defensiveCcOnly);
  const melee = character.rangeType === "melee";
  const protectionCount = skills.filter(s => s.hasShieldOrHeal || s.protection).length;
  const amp = usesSkillAmp(character, archetype);
  const { hasAmpScaling } = scalingProfile(character);
  const caster = combatProfile.baseSkillWeight >= .7;
  const sustained = archetype.id === "sustain_fighter" || archetype.id === "hp_amp_bruiser";
  const weaving = archetype.aaPerRotation >= 5 && (archetype.id === "as_skill_amp" ||
    archetype.combatStyle === "aa_dps" || combatProfile.baseAaWeight >= .5);
  const spellblade = combatProfile.baseAaWeight >= .3 && (combatProfile.baseSkillWeight >= .6 ||
    skills.some(s => s.isAutoAttackResetOrBuff));
  return (code: number, core?: number): [number, string] | null => {
    switch (code) {
      case 7100101: // 금강
        return melee && reliableCc ? [14, "근접 기본 스킬로 이동 불가 유발"] : null;
      case 7210101: // 가시 덤불
        return reliableCc ? [14, "기본 스킬 이동 불가로 피해 증폭"] : null;
      case 7100201: case 7100501: case 7300301: // 불괴, 응징, 와류
        if (!melee) return null;
        if (code === 7100501 && sustained && weaving) return [16, "피해를 받은 뒤 평타로 방출"];
        break;
      case 7200101: case 7110101: { // 초재생, 대담
        const coreProtects = core !== undefined && [7200501, 7200301, 7100401, 7000401].includes(core);
        if (!protectionCount && !coreProtects) return null;
        return [protectionCount > 1 || (protectionCount && coreProtects) ? 14 : 6, "보호막·회복으로 발동"];
      }
      case 7200201: // 증폭 드론
        if (amp && archetype.combatStyle === "burst") return [14, "궁극기와 스킬 폭딜 연계"];
        break;
      case 7200501: // 헌신
        if (!amp && !caster) return [-22, ""];
        if (caster && amp && protectionCount && (sustained || archetype.combatStyle === "utility"))
          return [melee ? 8 : 17, "스킬 연속 적중으로 보호막 갱신"];
        break;
      case 7000401: // 흡혈마
        if (sustained) return [17, "반복 교전으로 흡혈 중첩 유지"];
        break;
      case 7000501: case 7300201: // 벽력, 도깨비불
        if (!hasAmpScaling) return null;
        if (!amp) return [-35, ""];
        if (code === 7000501 && !melee) return [15, "원거리 스킬 견제"];
        return [archetype.combatStyle === "burst" ? 10 : 3, "스킬 피해 연계"];
      case 7300101: // 스텔라 차지
        return spellblade ? [12, "스킬 후 평타로 쿨다운 단축"] : [-20, ""];
      case 7000601: case 7000701:
        if (!weaving) return null;
        return [code === 7000601 ? 14 : 4, "연속 기본 공격 활용"];
      case 7210801: // 할인 쿠폰
        return [archetype.combatStyle === "burst" ? 13 : 19, "키오스크 할인으로 장비 완성 가속"];
      case 7211101: // 코인 토스
        return [archetype.combatStyle === "burst" ? 19 : 13, "처치 관여 시 추가 크레딧"];
    }
    return [0, ""];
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
  preferredTags.delete(character.rangeType === "ranged" ? "melee" : "ranged");
  const mechanics = traitMechanics(character, archetype);
  const pickRates = archetype.isMetaDefault ? character.weaponProfiles?.[character.defaultWeapon]?.corePickRates : undefined;
  function rank(candidates: TraitData[], core?: number): RankedTrait[] {
    return candidates.flatMap((trait) => {
      const trigger = mechanics(trait.code, core);
      if (!trigger) return [];
      const [bonus, reason] = trigger;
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
      const usage = pickRates?.[trait.code] ?? 0;
      const raw = bonus + 32 * usage + 20 + 29 * (statFit[0].weight + .45 * statFit[1].weight + .2 * statFit[2].weight) +
        11 * Math.min(3, matchingTags.length) + 8 * Math.min(2, activeSynergies.length) +
        5 * Math.min(2, preferredPassives) + (rangeMatch ? 8 : rangeMismatch ? -15 : 0) +
        (tags.has(archetype.combatStyle) && !preferredTags.has(archetype.combatStyle) ? 6 : 0);
      if (raw <= 0) return [];
      const score = round(raw <= 85 ? raw : 100 - 15 * Math.exp((85 - raw) / 15));
      const reasons = reason ? [reason] : [];
      if (usage) reasons.push(`13.3 다이아+ 무기별 채택률 ${round(usage * 100)}%`);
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
  }
  const [core, ...alternativeCores] = rank(traits.filter(t => t.tier === "Core"));
  if (!core) throw new Error("특성 추천에는 핵심 특성이 하나 이상 필요합니다.");
  const primaryGroup = core.trait.group;
  const subs = rank(traits.filter(t => t.tier !== "Core"), core.trait.code);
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
