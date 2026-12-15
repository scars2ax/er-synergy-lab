"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CalendarDays, ExternalLink, FileText, TrendingUp, X } from "lucide-react";
import type { ItemData, PatchIndex, PatchMover, PatchNoteEntry, PatchSnapshot, TierRank } from "@/engine";
import GameImage from "./GameImage";
import ItemIcon from "./ItemIcon";
import { GRADE_COLOR, PATCH_CHANGE_META, TIER_STYLE, cx } from "@/lib/ui";

export interface PatchDiffDrawerProps {
  open: boolean;
  onClose: () => void;
  current: PatchSnapshot;
  previous: PatchSnapshot | null;
  movers: PatchMover[]; // engine topPatchMovers for the current character/archetype
  index: PatchIndex;
  selectedVersion: string;
  onVersionChange: (v: string) => void;
  onItemClick?: (item: ItemData) => void;
}

type Category = PatchNoteEntry["category"];

const CATEGORY_ORDER: Category[] = ["character", "weapon", "armor", "trait", "system"];
const CATEGORY_LABEL: Record<Category, string> = {
  character: "실험체",
  weapon: "무기",
  armor: "방어구",
  trait: "특성",
  system: "시스템",
};

function TierChip({ tier, size = "md" }: { tier: TierRank; size?: "sm" | "md" }) {
  const s = TIER_STYLE[tier];
  return (
    <span
      className={cx(
        "inline-flex items-center justify-center rounded-md font-black",
        size === "sm" ? "h-5 w-5 text-[11px]" : "h-7 w-7 text-sm",
      )}
      style={{ background: s.gradient, color: s.text, boxShadow: `0 0 10px -2px ${s.glow}` }}
      title={`${tier} · ${s.label}`}
    >
      {tier}
    </span>
  );
}

function ChangeBadge({ type }: { type: PatchNoteEntry["changeType"] }) {
  const m = PATCH_CHANGE_META[type];
  return (
    <span
      className="shrink-0 rounded px-1.5 py-[1px] text-[10px] font-bold"
      style={{ color: m.color, background: `${m.color}1f`, border: `1px solid ${m.color}55` }}
    >
      {m.icon} {m.label}
    </span>
  );
}

export default function PatchDiffDrawer({
  open,
  onClose,
  current,
  previous,
  movers,
  index,
  selectedVersion,
  onVersionChange,
  onItemClick,
}: PatchDiffDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const [category, setCategory] = useState<Category | "all">("all");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const prevFocus = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => closeRef.current?.focus(), 0);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(t);
      prevFocus?.focus?.();
    };
  }, [open]);

  const grouped = useMemo(() => {
    const map: Record<Category, PatchNoteEntry[]> = { character: [], weapon: [], armor: [], trait: [], system: [] };
    for (const n of current.patchNotes ?? []) (map[n.category] ?? map.system).push(n);
    return map;
  }, [current.patchNotes]);

  /** Resolve an icon URL + accent for a patch note entry. */
  const resolveIcon = useMemo(() => {
    const byCode = <T extends { code: number; nameKo: string }>(list: T[], n: PatchNoteEntry) =>
      list.find((x) => (n.targetCode != null && x.code === n.targetCode) || x.nameKo === n.targetNameKo);
    return (n: PatchNoteEntry): { src: string | null; accent: string; item?: ItemData } => {
      if (n.category === "character") {
        const c = byCode(current.characters ?? [], n);
        return { src: c?.portraitUrl ?? null, accent: "#38bdf8" };
      }
      if (n.category === "weapon" || n.category === "armor") {
        const it = byCode(current.items ?? [], n);
        return { src: it?.iconUrl ?? null, accent: it ? GRADE_COLOR[it.grade] : "#f59e0b", item: it };
      }
      if (n.category === "trait") {
        const tr = byCode(current.traits ?? [], n);
        return { src: tr?.iconUrl ?? null, accent: "#a855f7" };
      }
      return { src: null, accent: "#64748b" };
    };
  }, [current.characters, current.items, current.traits]);

  const visibleCategories = CATEGORY_ORDER.filter(
    (c) => grouped[c].length > 0 && (category === "all" || category === c),
  );
  const totalNotes = CATEGORY_ORDER.reduce((s, c) => s + grouped[c].length, 0);

  // keep known versions selectable even if index lacks the current one
  const versionOptions = useMemo(() => {
    const list = [...(index.patches ?? [])];
    if (!list.some((p) => p.version === selectedVersion)) {
      list.unshift({ version: selectedVersion, releaseDate: current.releaseDate, sourceTitle: current.sourceTitle, file: "" });
    }
    return list;
  }, [index.patches, selectedVersion, current.releaseDate, current.sourceTitle]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex justify-end">
      <div className="fade-in absolute inset-0 bg-[#03060c]/70 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="patch-drawer-title"
        className="slide-in-right relative flex h-full w-full flex-col border-l border-[#24304a] bg-gradient-to-b from-[#101726] to-[#090d16] shadow-2xl shadow-black/70 sm:w-[520px]"
      >
        {/* header */}
        <header className="border-b border-[#24304a] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id="patch-drawer-title" className="hud-title text-base">
              <FileText size={17} className="text-sky-400" />
              패치노트 변동
            </h2>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="rounded-lg border border-[#24304a] bg-[#101726] p-1.5 text-slate-400 transition hover:border-slate-500 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <X size={16} />
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <select
              value={selectedVersion}
              onChange={(e) => onVersionChange(e.target.value)}
              aria-label="패치 버전 선택"
              className="rounded-lg border border-sky-400/50 bg-[#090d16] px-2.5 py-1.5 text-sm font-bold text-sky-300 focus:outline-none focus:ring-2 focus:ring-sky-400"
            >
              {versionOptions.map((p) => (
                <option key={p.version} value={p.version} className="bg-[#101726] text-slate-100">
                  {p.version} 패치
                </option>
              ))}
            </select>
            <span className="text-slate-500">
              vs <span className="font-bold text-slate-300">{previous?.patchVersion ?? current.previousPatchVersion ?? "—"}</span>
            </span>
            {current.releaseDate && (
              <span className="flex items-center gap-1 text-slate-500">
                <CalendarDays size={12} />
                {current.releaseDate}
              </span>
            )}
          </div>
          {current.sourceUrl && (
            <a
              href={current.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex max-w-full items-center gap-1 truncate text-xs text-sky-400 hover:text-sky-300 hover:underline"
            >
              <span className="truncate">{current.sourceTitle || "공식 패치노트"}</span>
              <ExternalLink size={11} className="shrink-0" />
            </a>
          )}
        </header>

        <div className="scrollbar-thin flex-1 space-y-6 overflow-y-auto p-4">
          {/* movers */}
          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-slate-300">
              <TrendingUp size={14} className="text-sky-400" />
              티어 변동 TOP
              <span className="font-normal text-slate-500">· 현재 빌드 기준</span>
            </h3>
            {!previous || movers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#24304a] p-4 text-center text-xs text-slate-500">
                {previous ? "이전 패치 대비 큰 변동 없음" : "비교할 이전 패치 데이터가 없습니다"}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {movers.map((m) => {
                  const up = m.scoreDiff >= 0;
                  const diff = Math.round(m.scoreDiff);
                  const clickable = !!onItemClick;
                  const body = (
                    <>
                      <ItemIcon item={m.item} size={44} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-bold text-slate-100">{m.item.nameKo}</span>
                          <span
                            className="shrink-0 text-xs font-black tabular-nums"
                            style={{ color: up ? "#22c55e" : "#ef4444" }}
                          >
                            {up ? "▲ +" : "▼ "}
                            {diff}
                          </span>
                        </div>
                        {m.reasonKo && <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-400">{m.reasonKo}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <TierChip tier={m.prevTier} />
                        <ArrowRight size={13} style={{ color: up ? "#22c55e" : "#ef4444" }} />
                        <TierChip tier={m.currTier} />
                      </div>
                    </>
                  );
                  return (
                    <li key={m.item.code}>
                      {clickable ? (
                        <button
                          type="button"
                          onClick={() => onItemClick?.(m.item)}
                          className="flex w-full items-center gap-3 rounded-xl border border-[#24304a] bg-[#101726] p-2.5 text-left transition hover:border-sky-400/50 hover:bg-[#172033] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                        >
                          {body}
                        </button>
                      ) : (
                        <div className="flex items-center gap-3 rounded-xl border border-[#24304a] bg-[#101726] p-2.5">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* patch notes */}
          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-slate-300">
              <FileText size={14} className="text-sky-400" />
              패치노트
              <span className="font-normal text-slate-500">· {totalNotes}건</span>
            </h3>
            {totalNotes === 0 ? (
              <p className="rounded-xl border border-dashed border-[#24304a] p-4 text-center text-xs text-slate-500">
                등록된 패치노트가 없습니다
              </p>
            ) : (
              <>
                <div role="tablist" aria-label="패치노트 분류" className="scrollbar-thin mb-3 flex gap-1.5 overflow-x-auto pb-1">
                  {(["all", ...CATEGORY_ORDER] as const).map((c) => {
                    const count = c === "all" ? totalNotes : grouped[c].length;
                    if (c !== "all" && count === 0) return null;
                    const active = category === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setCategory(c)}
                        className={cx(
                          "shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition",
                          active
                            ? "border-sky-400/70 bg-sky-400/10 text-sky-300"
                            : "border-[#24304a] bg-[#101726] text-slate-400 hover:text-slate-200",
                        )}
                      >
                        {c === "all" ? "전체" : CATEGORY_LABEL[c]}
                        <span className="ml-1 tabular-nums opacity-60">{count}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-4">
                  {visibleCategories.map((c) => (
                    <div key={c}>
                      <div className="mb-1.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {CATEGORY_LABEL[c]}
                        <span className="h-px flex-1 bg-[#24304a]" />
                      </div>
                      <ul className="space-y-1.5">
                        {grouped[c].map((n, i) => {
                          const icon = resolveIcon(n);
                          const clickable = !!icon.item && !!onItemClick;
                          return (
                            <li key={`${n.targetNameKo}-${i}`} className="rounded-xl border border-[#24304a] bg-[#101726] p-2.5">
                              <div className="flex items-start gap-2.5">
                                {c !== "system" &&
                                  (clickable ? (
                                    <button
                                      type="button"
                                      onClick={() => icon.item && onItemClick?.(icon.item)}
                                      aria-label={`${n.targetNameKo} 상세 보기`}
                                      className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                    >
                                      <ItemIcon item={icon.item!} size={36} />
                                    </button>
                                  ) : (
                                    <GameImage
                                      src={icon.src}
                                      alt={n.targetNameKo}
                                      accent={icon.accent}
                                      className="h-9 w-9 border border-[#24304a] bg-[#090d16]"
                                      fit={c === "character" ? "cover" : "contain"}
                                      position={c === "character" ? "center top" : undefined}
                                    />
                                  ))}
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate text-sm font-bold text-slate-100">{n.targetNameKo}</span>
                                    <ChangeBadge type={n.changeType} />
                                  </div>
                                  {n.details.length > 0 && (
                                    <ul className="mt-1 space-y-0.5">
                                      {n.details.map((d, j) => (
                                        <li key={j} className="flex gap-1.5 text-[11px] leading-relaxed text-slate-400">
                                          <span className="text-slate-600">·</span>
                                          <span>{d}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
