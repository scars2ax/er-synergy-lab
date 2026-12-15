import { mergeCustomWeights, specialize } from "./archetypes";
import { round } from "./combat";
import { applyPatchDiff } from "./diff";
import { recommendSkills, recommendTraits } from "./recommender";
import { assembleRecommendedBuild, ITEM_SLOTS, rankItems } from "./scoring";
import type {
  ArchetypeDefinition, BuildAnalysisResult, CharacterData, GradeFilter, ItemGrade, PatchSnapshot, StatKey, WeaponType,
} from "./types";

export type * from "./types";
export { ARCHETYPE_PRESETS, getCharacterArchetypes, mergeCustomWeights, scalingProfile, usesSkillAmp } from "./archetypes";
export { STAT_LABELS_KO, SLOT_LABELS_KO, GRADE_LABELS_KO, TRAIT_GROUP_META } from "./labels";

const GRADES: Record<GradeFilter, ItemGrade[]> = {
  legend: ["Legend"], includeMythic: ["Legend", "Mythic"], mythic: ["Mythic"], all: ["Epic", "Legend", "Mythic"],
};

export function evaluateBuild(params: {
  snapshot: PatchSnapshot;
  previousSnapshot?: PatchSnapshot | null;
  character: CharacterData;
  weaponType: WeaponType;
  archetype: ArchetypeDefinition;
  customWeights?: Partial<Record<StatKey, number>>;
  gradeFilter?: GradeFilter | ItemGrade[];
}): BuildAnalysisResult {
  const { snapshot, previousSnapshot, weaponType, customWeights, gradeFilter = "legend" } = params;
  const character = { ...params.character, defaultWeapon: weaponType };
  const grades = Array.isArray(gradeFilter) ? gradeFilter : GRADES[gradeFilter];
  const weights = mergeCustomWeights(params.archetype, customWeights);
  const archetype = specialize(character, weights);
  function rank(patch: PatchSnapshot, allowed: ItemGrade[], subject = character) {
    const eligible = patch.items.filter(item =>
      (item.slot !== "Weapon" || item.weaponType === weaponType) && allowed.includes(item.grade));
    const equipped = { ...subject, defaultWeapon: weaponType };
    return rankItems(eligible, equipped, specialize(equipped, weights));
  }
  const tierListBySlot = rank(snapshot, grades);
  const allRankedItems = ITEM_SLOTS.flatMap(slot => tierListBySlot[slot]);
  const singleBloodSample = grades.includes("Mythic") && grades.some(grade => grade !== "Mythic");
  const recommendedLoadout = assembleRecommendedBuild(tierListBySlot, character, archetype, singleBloodSample);
  const { totalStats, activePassives } = recommendedLoadout;
  const previousCharacter = previousSnapshot?.characters.find(c => c.code === character.code);
  const previousItems = previousSnapshot ? rank(previousSnapshot, grades, previousCharacter) : undefined;

  // Always compare a single slot against the optimized Legend core, even in Mythic-only mode.
  const core = gradeFilter === "legend" ? recommendedLoadout :
    assembleRecommendedBuild(rank(snapshot, GRADES.legend), character, archetype);
  const mythics = gradeFilter === "mythic" ? tierListBySlot : rank(snapshot, GRADES.mythic);
  const mythicUpgrades = ITEM_SLOTS.flatMap(slot => {
    const legend = core[slot];
    const upgrade = mythics[slot].find(r => !r.mismatch);
    return legend && upgrade ? [{ slot, legend, upgrade, scoreDiff: round(upgrade.score - legend.score) }] : [];
  }).sort((a, b) => b.scoreDiff - a.scoreDiff);
  return {
    archetype, recommendedLoadout, tierListBySlot, allRankedItems, mythicUpgrades,
    skillRecommendation: recommendSkills(character, archetype, totalStats, activePassives),
    traitRecommendation: recommendTraits(snapshot.traits, character, archetype, activePassives),
    topPatchMovers: previousItems ? applyPatchDiff(allRankedItems, ITEM_SLOTS.flatMap((slot) => previousItems[slot])) : [],
  };
}
