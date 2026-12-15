import type { BuildAnalysisResult, RankedItem } from "@/engine";
import { SLOT_LABEL_KO } from "@/lib/ui";
import ItemIcon from "./ItemIcon";

export default function MythicUpgrades({ upgrades, onItemClick }: {
  upgrades: BuildAnalysisResult["mythicUpgrades"];
  onItemClick: (ranked: RankedItem) => void;
}) {
  return (
    <section className="hud-panel p-4 sm:p-5" aria-labelledby="upgrade-title">
      <h2 id="upgrade-title" className="hud-title">
        <span className="h-2 w-2 rounded-full bg-rose-400" />후반 혈템(초월) 업그레이드 추천
      </h2>
      <p className="hud-sub mt-1">
        VF 혈액 샘플 1개로 한 부위만 교체할 때의 후보입니다. 같은 부위의 전설 코어와 비교한 아이템 점수 차이입니다.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {upgrades.map(({ slot, legend, upgrade, scoreDiff }) => (
          <button type="button" key={slot} onClick={() => onItemClick(upgrade)}
            title={[upgrade.adaptiveLabelKo, ...upgrade.reasonsKo].filter(Boolean).join("\n")}
            className="flex min-w-0 flex-col gap-2 rounded-xl border border-[#28334a] bg-[#0b1120] p-3 text-left transition hover:border-rose-400 focus-visible:ring-2 focus-visible:ring-rose-400">
            <span className="flex w-full items-center justify-between text-xs">
              <span className="font-semibold text-slate-400">{SLOT_LABEL_KO[slot]}</span>
              <span className={scoreDiff > 0 ? "font-bold text-emerald-300" : "text-slate-400"}>
                {scoreDiff > 0 ? "+" : "전설 유지 · "}{scoreDiff.toFixed(2)}점
              </span>
            </span>
            <span className="flex items-center gap-2">
              <ItemIcon item={upgrade.item} size={44} />
              <span className="break-keep">
                <span className="block text-[11px] text-slate-400">{legend.item.nameKo} →</span>
                <span className="text-[13px] font-bold text-rose-200">{upgrade.item.nameKo}</span>
              </span>
            </span>
            {upgrade.adaptiveLabelKo && <span className="text-[11px] text-violet-300">{upgrade.adaptiveLabelKo}</span>}
          </button>
        ))}
        {!upgrades.length && <p className="text-sm text-slate-400">비교할 수 있는 초월 장비가 없습니다.</p>}
      </div>
    </section>
  );
}
