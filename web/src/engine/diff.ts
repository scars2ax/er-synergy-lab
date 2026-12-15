import { round } from "./combat";
import type { BuildAnalysisResult, PatchMover, RankedItem } from "./types";

export function applyPatchDiff(
  current: BuildAnalysisResult | readonly RankedItem[],
  previous: BuildAnalysisResult | readonly RankedItem[],
): PatchMover[] {
  const previousItems = "allRankedItems" in previous ? previous.allRankedItems : previous;
  const currentItems = "allRankedItems" in current ? current.allRankedItems : current;
  const byCode = new Map(previousItems.map((entry) => [entry.item.code, entry]));
  const movers = [];
  for (const entry of currentItems) {
    const prior = byCode.get(entry.item.code);
    if (!prior) {
      entry.patchDelta = { scoreDiff: 0, rankDiff: 0, isNew: true };
      continue;
    }

    const scoreDiff = round(entry.score - prior.score);
    // Positive rank movement means the item climbed toward rank one.
    const rankDiff = prior.item.slot === entry.item.slot ? prior.rankInSlot - entry.rankInSlot : 0;
    entry.patchDelta = { scoreDiff, rankDiff, prevTier: prior.tier };
    if (scoreDiff !== 0 || rankDiff !== 0 || prior.tier !== entry.tier) {
      const changes = [];
      if (prior.adaptiveLabelKo !== entry.adaptiveLabelKo && entry.adaptiveLabelKo) changes.push(entry.adaptiveLabelKo);
      if (scoreDiff) changes.push(`점수 ${scoreDiff > 0 ? "+" : ""}${scoreDiff}`);
      if (rankDiff) changes.push(`${Math.abs(rankDiff)}계단 ${rankDiff > 0 ? "상승" : "하락"}`);
      if (prior.tier !== entry.tier) changes.push(`${prior.tier} → ${entry.tier}`);
      movers.push({
        item: entry.item, prevTier: prior.tier, currTier: entry.tier, scoreDiff,
        reasonKo: [entry.item.patchSummaryKo, ...changes].filter(Boolean).join(" · "),
        rankDiff,
      });
    }
  }
  const top = movers.sort((a, b) =>
    Math.abs(b.scoreDiff) - Math.abs(a.scoreDiff) ||
    Math.abs(b.rankDiff) - Math.abs(a.rankDiff) || a.item.code - b.item.code,
  ).slice(0, 8).map(({ item, prevTier, currTier, scoreDiff, reasonKo }) =>
    ({ item, prevTier, currTier, scoreDiff, reasonKo }));
  if ("topPatchMovers" in current) current.topPatchMovers = top;
  return top;
}
