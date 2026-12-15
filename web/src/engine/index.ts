import { mergeCustomWeights } from "./archetypes";
import { applyPatchDiff } from "./diff";
import { recommendSkills, recommendTraits } from "./recommender";
import { assembleRecommendedBuild, ITEM_SLOTS, rankItems } from "./scoring";
import type {
  ArchetypeDefinition, BuildAnalysisResult, CharacterData, ItemGrade, PatchSnapshot, StatKey, WeaponType,
} from "./types";

export type * from "./types";
export { ARCHETYPE_PRESETS, getCharacterArchetypes, mergeCustomWeights } from "./archetypes";
export { STAT_LABELS_KO, SLOT_LABELS_KO, GRADE_LABELS_KO, TRAIT_GROUP_META } from "./labels";

export function evaluateBuild(params: {
  snapshot: PatchSnapshot;
  previousSnapshot?: PatchSnapshot | null;
  character: CharacterData;
  weaponType: WeaponType;
  archetype: ArchetypeDefinition;
  customWeights?: Partial<Record<StatKey, number>>;
  gradeFilter?: ItemGrade[];
}): BuildAnalysisResult {
  const { snapshot, previousSnapshot, character, weaponType, customWeights, gradeFilter } = params;
  const archetype = mergeCustomWeights(params.archetype, customWeights);
  const eligible = (patch: PatchSnapshot) => patch.items.filter((item) =>
    (item.slot !== "Weapon" || item.weaponType === weaponType) &&
      (!gradeFilter || gradeFilter.includes(item.grade)));
  const tierListBySlot = rankItems(eligible(snapshot), character, archetype);
  const allRankedItems = ITEM_SLOTS.flatMap((slot) => tierListBySlot[slot]);
  const recommendedLoadout = assembleRecommendedBuild(tierListBySlot, character, archetype);
  const { totalStats, activePassives } = recommendedLoadout;
  const previousItems = previousSnapshot ? rankItems(
    eligible(previousSnapshot),
    previousSnapshot.characters.find((candidate) => candidate.code === character.code) ?? character,
    archetype,
  ) : undefined;
  return {
    archetype, recommendedLoadout, tierListBySlot, allRankedItems,
    skillRecommendation: recommendSkills(character, archetype, totalStats, activePassives),
    traitRecommendation: recommendTraits(snapshot.traits, character, archetype, activePassives),
    topPatchMovers: previousItems ? applyPatchDiff(allRankedItems, ITEM_SLOTS.flatMap((slot) => previousItems[slot])) : [],
  };
}
