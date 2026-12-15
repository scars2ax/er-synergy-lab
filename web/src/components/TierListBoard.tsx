"use client";

import { useEffect, useMemo, useState } from "react";
import { Footprints, Hand, HardHat, LayoutGrid, Search, Shield, Star, Sword, X } from "lucide-react";
import type { ItemSlot, RankedItem, TierRank } from "@/engine";
import ItemIcon from "./ItemIcon";
import {
  GRADE_COLOR,
  GRADE_LABEL_KO,
  SLOT_LABEL_KO,
  SLOT_ORDER,
  TIER_ORDER,
  TIER_STYLE,
  cx,
} from "@/lib/ui";

export interface TierListBoardProps {
  tierListBySlot: Record<ItemSlot, RankedItem[]>;
  allRankedItems: RankedItem[];
  gradeFilter: "high" | "all"; // "high" = 신화+전설
  onGradeFilterChange: (g: "high" | "all") => void;
  onItemClick: (ranked: RankedItem) => void;
  /** item codes currently in the recommended loadout — show a small cyan "추천" star marker */
  recommendedCodes: number[];
  /** optional slot to focus (e.g. user clicked a build slot); component also has internal tab state */
  focusSlot?: ItemSlot | null;
}

type Tab = "all" | ItemSlot;

const SLOT_ICON: Record<ItemSlot, typeof Sword> = {
  Weapon: Sword,
  Chest: Shield,
  Head: HardHat,
  Arm: Hand,
  Leg: Footprints,
};

const BREAKDOWN_ROWS: { key: keyof RankedItem["breakdown"]; label: string; color: string }[] = [
  { key: "statScore", label: "스탯 효율", color: "#38bdf8" },
  { key: "skillSimScore", label: "스킬 계수 적합", color: "#a855f7" },
  { key: "passiveSynergyScore", label: "고유효과 시너지", color: "#f59e0b" },
];

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, v));
}

/** Patch movement badge content, or null when the movement is negligible. */
function patchBadge(r: RankedItem): { text: string; color: string; bg: string } | null {
  const d = r.patchDelta;
  if (!d) return null;
  if (d.isNew) return { text: "NEW", color: "#04121f", bg: "#38bdf8" };
  const diff = Math.round(d.scoreDiff);
  if (Math.abs(d.scoreDiff) < 1 || diff === 0) return null;
  return diff > 0
    ? { text: `▲+${diff}`, color: "#ffffff", bg: "#16a34a" }
    : { text: `▼${diff}`, color: "#ffffff", bg: "#dc2626" };
}

function ItemTile({
  ranked,
  recommended,
  showSlot,
  onClick,
}: {
  ranked: RankedItem;
  recommended: boolean;
  showSlot: boolean;
  onClick: () => void;
}) {
  const { item } = ranked;
  const badge = patchBadge(ranked);
  const SlotIcon = SLOT_ICON[item.slot];
  const gradeColor = GRADE_COLOR[item.grade];

  return (
    <div className="group relative w-[76px]">
      <button
        type="button"
        onClick={onClick}
        aria-label={`${item.nameKo} · ${ranked.tier}티어 · ${Math.round(ranked.score)}점${recommended ? " · 추천" : ""}`}
        className={cx(
          "flex w-full flex-col items-center gap-1 rounded-xl p-1 pb-1.5 transition",
          "hover:-translate-y-0.5 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400",
          recommended && "bg-sky-400/[0.06] ring-1 ring-sky-400/60 shadow-[0_0_14px_-4px_rgba(56,189,248,.7)]",
        )}
      >
        <div className="relative">
          <ItemIcon item={item} size={60} />
          {/* score pill */}
          <span className="absolute -right-1.5 -top-1.5 rounded-full border border-[#24304a] bg-[#090d16]/95 px-1.5 py-[1px] text-[10px] font-black tabular-nums text-slate-100 shadow">
            {Math.round(ranked.score)}
          </span>
          {/* patch movement */}
          {badge && (
            <span
              className="absolute -left-1.5 -top-1.5 rounded-md px-1 py-[1px] text-[9px] font-black leading-tight shadow"
              style={{ background: badge.bg, color: badge.color }}
            >
              {badge.text}
            </span>
          )}
          {/* recommended star */}
          {recommended && (
            <span
              className="absolute -bottom-1 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-sky-400 text-[#04121f] shadow-[0_0_10px_rgba(56,189,248,.8)]"
              title="추천 빌드"
            >
              <Star size={11} strokeWidth={3} fill="currentColor" />
            </span>
          )}
          {/* slot badge */}
          {showSlot && (
            <span
              className="absolute -bottom-1 -left-1 flex h-[18px] w-[18px] items-center justify-center rounded-md border border-[#24304a] bg-[#101726] text-slate-300"
              title={SLOT_LABEL_KO[item.slot]}
            >
              <SlotIcon size={10} />
            </span>
          )}
        </div>
        <span className="w-full truncate text-center text-[11px] font-semibold leading-tight text-slate-200">
          {item.nameKo}
        </span>
      </button>

      {/* hover preview (desktop) */}
      <div
        role="tooltip"
        className={cx(
          "pointer-events-none invisible absolute bottom-full left-1/2 z-50 mb-2 hidden w-64 -translate-x-1/2 opacity-0 transition duration-150 md:block",
          "group-hover:visible group-hover:opacity-100",
        )}
      >
        <div className="rounded-xl border border-[#24304a] bg-[#0b1120]/95 p-3 shadow-2xl shadow-black/60 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <ItemIcon item={item} size={44} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold text-slate-50">{item.nameKo}</div>
              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="font-bold" style={{ color: gradeColor }}>
                  {GRADE_LABEL_KO[item.grade]}
                </span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-400">{SLOT_LABEL_KO[item.slot]}</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xl font-black leading-none tabular-nums text-slate-50">{Math.round(ranked.score)}</div>
              <div
                className="mt-1 inline-block rounded px-1.5 text-[10px] font-black"
                style={{ background: TIER_STYLE[ranked.tier].gradient, color: TIER_STYLE[ranked.tier].text }}
              >
                {ranked.tier}
              </div>
            </div>
          </div>
          <div className="mt-2.5 space-y-1.5">
            {BREAKDOWN_ROWS.map((b) => {
              const v = clamp01(ranked.breakdown[b.key]);
              return (
                <div key={b.key} className="flex items-center gap-2 text-[10px]">
                  <span className="w-20 shrink-0 text-slate-400">{b.label}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
                    <div className="h-full rounded-full" style={{ width: `${v}%`, background: b.color }} />
                  </div>
                  <span className="w-6 text-right font-bold tabular-nums text-slate-300">{Math.round(v)}</span>
                </div>
              );
            })}
          </div>
          {ranked.reasonsKo[0] && (
            <p className="mt-2.5 border-t border-[#24304a] pt-2 text-[11px] leading-snug text-slate-300">
              {ranked.reasonsKo[0]}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TierListBoard({
  tierListBySlot,
  allRankedItems,
  gradeFilter,
  onGradeFilterChange,
  onItemClick,
  recommendedCodes,
  focusSlot,
}: TierListBoardProps) {
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (focusSlot) setTab(focusSlot);
  }, [focusSlot]);

  const recommendedSet = useMemo(() => new Set(recommendedCodes), [recommendedCodes]);

  const filtered = useMemo(() => {
    const source = tab === "all" ? allRankedItems : (tierListBySlot[tab] ?? []);
    const q = query.trim().toLowerCase();
    return source
      .filter((r) => (gradeFilter === "high" ? r.item.grade !== "Epic" : true))
      .filter((r) => {
        if (!q) return true;
        return r.item.nameKo.toLowerCase().includes(q) || r.item.nameEn.toLowerCase().includes(q);
      })
      .slice()
      .sort((a, b) => b.score - a.score);
  }, [tab, allRankedItems, tierListBySlot, gradeFilter, query]);

  const byTier = useMemo(() => {
    const map: Record<TierRank, RankedItem[]> = { S: [], A: [], B: [], C: [], D: [] };
    for (const r of filtered) (map[r.tier] ?? map.D).push(r);
    return map;
  }, [filtered]);

  const slotCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 };
    const pass = (r: RankedItem) => (gradeFilter === "high" ? r.item.grade !== "Epic" : true);
    counts.all = allRankedItems.filter(pass).length;
    for (const s of SLOT_ORDER) counts[s] = (tierListBySlot[s] ?? []).filter(pass).length;
    return counts;
  }, [allRankedItems, tierListBySlot, gradeFilter]);

  const tabs: { id: Tab; label: string; Icon: typeof Sword }[] = [
    { id: "all", label: "전체", Icon: LayoutGrid },
    ...SLOT_ORDER.map((s) => ({ id: s as Tab, label: SLOT_LABEL_KO[s], Icon: SLOT_ICON[s] })),
  ];

  return (
    <section className="hud-panel p-4 sm:p-5" aria-labelledby="tierlist-title">
      {/* header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="tierlist-title" className="hud-title text-lg">
            <LayoutGrid size={18} className="text-sky-400" />
            아이템 티어표
          </h2>
          <p className="hud-sub mt-0.5">선택한 실험체·빌드 기준 시너지 점수로 정렬 · 아이템을 눌러 상세 분석</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* grade segmented control */}
          <div role="radiogroup" aria-label="등급 필터" className="flex rounded-lg border border-[#24304a] bg-[#090d16] p-0.5">
            {(
              [
                { id: "high", label: "신화+전설" },
                { id: "all", label: "전체" },
              ] as const
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                role="radio"
                aria-checked={gradeFilter === g.id}
                onClick={() => onGradeFilterChange(g.id)}
                className={cx(
                  "rounded-md px-3 py-1 text-xs font-bold transition",
                  gradeFilter === g.id
                    ? "bg-sky-400 text-[#04121f] shadow-[0_0_12px_-2px_rgba(56,189,248,.7)]"
                    : "text-slate-400 hover:text-slate-200",
                )}
              >
                {g.label}
              </button>
            ))}
          </div>
          {/* search */}
          <label className="relative flex items-center">
            <Search size={14} className="pointer-events-none absolute left-2.5 text-slate-500" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="아이템 검색"
              aria-label="아이템 검색"
              className="w-40 rounded-lg border border-[#24304a] bg-[#090d16] py-1.5 pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400/70 focus:outline-none sm:w-48"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="검색어 지우기"
                className="absolute right-2 text-slate-500 hover:text-slate-200"
              >
                <X size={13} />
              </button>
            )}
          </label>
        </div>
      </div>

      {/* slot tabs */}
      <div role="tablist" aria-label="부위" className="scrollbar-thin mt-4 flex gap-1.5 overflow-x-auto pb-1">
        {tabs.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              className={cx(
                "flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition",
                active
                  ? "border-sky-400/70 bg-sky-400/10 text-sky-300 shadow-[0_0_14px_-6px_rgba(56,189,248,.9)]"
                  : "border-[#24304a] bg-[#101726] text-slate-400 hover:border-slate-500 hover:text-slate-200",
              )}
            >
              <Icon size={14} />
              {label}
              <span className={cx("tabular-nums text-[10px]", active ? "text-sky-400/80" : "text-slate-600")}>
                {slotCounts[id] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* tier rows */}
      <div className="mt-4 space-y-2">
        {TIER_ORDER.map((tier) => {
          const style = TIER_STYLE[tier];
          const items = byTier[tier];
          return (
            <div
              key={tier}
              className="flex items-stretch overflow-visible rounded-xl border border-[#24304a] bg-[#090d16]/60"
            >
              <div
                className="flex w-[64px] shrink-0 flex-col items-center justify-center rounded-l-xl py-2 sm:w-[78px]"
                style={{ background: style.gradient, color: style.text, boxShadow: `0 0 18px -4px ${style.glow}` }}
              >
                <span className="text-3xl font-black leading-none drop-shadow sm:text-4xl">{tier}</span>
                <span className="mt-1 text-[10px] font-bold opacity-90">{style.label}</span>
                <span className="text-[10px] font-semibold tabular-nums opacity-75">{items.length}개</span>
              </div>
              <div className="flex min-h-[96px] flex-1 flex-wrap content-start items-start gap-1.5 p-2 sm:gap-2">
                {items.length === 0 ? (
                  <span className="self-center px-2 text-xs text-slate-600">해당 없음</span>
                ) : (
                  items.map((r) => (
                    <ItemTile
                      key={r.item.code}
                      ranked={r}
                      recommended={recommendedSet.has(r.item.code)}
                      showSlot={tab === "all"}
                      onClick={() => onItemClick(r)}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="mt-3 text-center text-xs text-slate-500">조건에 맞는 아이템이 없습니다.</p>
      )}

      {/* legend */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#24304a] pt-3 text-[10px] text-slate-400">
        <span className="flex items-center gap-1">
          <span className="rounded-full border border-[#24304a] bg-[#090d16] px-1.5 font-black text-slate-100">94</span>
          시너지 점수
        </span>
        <span className="flex items-center gap-1">
          <span className="rounded bg-sky-400 px-1 font-black text-[#04121f]">NEW</span>
          신규
        </span>
        <span className="flex items-center gap-1">
          <span className="rounded bg-green-600 px-1 font-black text-white">▲+N</span>
          <span className="rounded bg-red-600 px-1 font-black text-white">▼-N</span>
          이전 패치 대비 점수 변동
        </span>
        <span className="flex items-center gap-1">
          <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-sky-400 text-[#04121f]">
            <Star size={8} strokeWidth={3} fill="currentColor" />
          </span>
          추천 빌드 포함
        </span>
      </div>
    </section>
  );
}
