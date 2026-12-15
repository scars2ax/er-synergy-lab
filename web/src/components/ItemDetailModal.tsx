"use client";

import { useEffect, useMemo, useRef } from "react";
import { ArrowRight, BarChart3, FileText, Sparkles, X, Zap } from "lucide-react";
import type { ItemData, PatchNoteEntry, RankedItem, StatKey } from "@/engine";
import ItemIcon from "./ItemIcon";
import {
  GRADE_COLOR,
  GRADE_LABEL_KO,
  PASSIVE_TAG_KO,
  PATCH_CHANGE_META,
  SLOT_LABEL_KO,
  STAT_LABEL_KO,
  TIER_STYLE,
  WEAPON_LABEL_KO,
  formatStat,
} from "@/lib/ui";

export interface ItemDetailModalProps {
  ranked: RankedItem | null; // null = closed
  previousItem?: ItemData | null; // same code item from previous patch snapshot, for stat diff
  patchNotes?: PatchNoteEntry[]; // current snapshot patch notes
  onClose: () => void;
}

const BREAKDOWN_ROWS: { key: keyof RankedItem["breakdown"]; label: string; color: string }[] = [
  { key: "statScore", label: "스탯 효율", color: "#38bdf8" },
  { key: "skillSimScore", label: "스킬 계수 적합", color: "#a855f7" },
  { key: "passiveSynergyScore", label: "고유효과 시너지", color: "#f59e0b" },
];

function clamp100(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, v));
}

function SectionTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h3 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold tracking-tight text-slate-300">
      <span className="text-sky-400">{icon}</span>
      {children}
    </h3>
  );
}

export default function ItemDetailModal({ ranked, previousItem, patchNotes, onClose }: ItemDetailModalProps) {
  const open = ranked !== null;
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Esc to close + body scroll lock + focus close button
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

  const item = ranked?.item;

  const statRows = useMemo(() => {
    if (!item) return [];
    const keys = new Set<StatKey>(Object.keys(item.stats) as StatKey[]);
    if (previousItem) for (const k of Object.keys(previousItem.stats) as StatKey[]) keys.add(k);
    return [...keys]
      .filter((k) => k in STAT_LABEL_KO)
      .map((k) => {
        const cur = item.stats[k] ?? 0;
        const prev = previousItem ? (previousItem.stats[k] ?? 0) : undefined;
        const changed = prev !== undefined && Math.abs(prev - cur) > 1e-9;
        return { key: k, cur, prev, changed };
      })
      .filter((r) => r.cur !== 0 || r.changed);
  }, [item, previousItem]);

  const matchedNotes = useMemo(() => {
    if (!item || !patchNotes) return [];
    return patchNotes.filter((n) => n.targetCode != null ? n.targetCode === item.code : n.targetNameKo === item.nameKo);
  }, [item, patchNotes]);

  if (!ranked || !item) return null;

  const tierStyle = TIER_STYLE[ranked.tier];
  const gradeColor = GRADE_COLOR[item.grade];
  const delta = ranked.patchDelta;
  const patchMeta = item.patchChange ? PATCH_CHANGE_META[item.patchChange] : null;
  const hasPatchSection =
    !!patchMeta || !!item.patchSummaryKo || matchedNotes.length > 0 || (!!delta && (delta.isNew || Math.abs(delta.scoreDiff) >= 1 || (delta.prevTier && delta.prevTier !== ranked.tier)));

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4">
      <div className="fade-in absolute inset-0 bg-[#03060c]/75 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-detail-title"
        className="pop-in relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-[#24304a] bg-gradient-to-b from-[#172033] to-[#0b1120] shadow-2xl shadow-black/70 sm:max-w-2xl sm:rounded-2xl"
      >
        {/* glow accent */}
        <div
          className="pointer-events-none absolute -top-24 left-1/2 h-48 w-[120%] -translate-x-1/2 rounded-full opacity-30 blur-3xl"
          style={{ background: gradeColor }}
          aria-hidden
        />
        {/* mobile grabber */}
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-slate-600 sm:hidden" aria-hidden />

        {/* header */}
        <div className="relative flex items-start gap-4 border-b border-[#24304a] p-4 sm:p-5">
          <ItemIcon item={item} size={96} showGradeRibbon />
          <div className="min-w-0 flex-1">
            <h2 id="item-detail-title" className="truncate text-xl font-black text-slate-50 sm:text-2xl">
              {item.nameKo}
            </h2>
            <p className="truncate text-xs text-slate-400">{item.nameEn}</p>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold">
              <span
                className="rounded-md border px-2 py-0.5"
                style={{ borderColor: `${gradeColor}88`, color: gradeColor, background: `${gradeColor}1a` }}
              >
                {GRADE_LABEL_KO[item.grade]}
              </span>
              <span className="rounded-md border border-[#24304a] bg-[#101726] px-2 py-0.5 text-slate-300">
                {SLOT_LABEL_KO[item.slot]}
              </span>
              {item.weaponType && (
                <span className="rounded-md border border-[#24304a] bg-[#101726] px-2 py-0.5 text-slate-300">
                  {WEAPON_LABEL_KO[item.weaponType] ?? item.weaponType}
                </span>
              )}
              {patchMeta && (
                <span
                  className="rounded-md px-2 py-0.5"
                  style={{ color: patchMeta.color, background: `${patchMeta.color}1f`, border: `1px solid ${patchMeta.color}66` }}
                >
                  {patchMeta.icon} {patchMeta.label}
                </span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="rounded-lg border border-[#24304a] bg-[#101726] p-1.5 text-slate-400 transition hover:border-slate-500 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <X size={16} />
            </button>
            <div className="flex items-center gap-2">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-xl text-2xl font-black"
                style={{ background: tierStyle.gradient, color: tierStyle.text, boxShadow: `0 0 20px -4px ${tierStyle.glow}` }}
                title={`${ranked.tier} 티어 · ${tierStyle.label}`}
              >
                {ranked.tier}
              </div>
              <div className="text-right">
                <div className="text-3xl font-black leading-none tabular-nums text-slate-50">{Math.round(ranked.score)}</div>
                <div className="text-[10px] text-slate-500">시너지 점수</div>
              </div>
            </div>
          </div>
        </div>

        {/* body */}
        <div className="scrollbar-thin relative flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* breakdown */}
          <section>
            <SectionTitle icon={<BarChart3 size={14} />}>점수 구성</SectionTitle>
            <div className="space-y-2 rounded-xl border border-[#24304a] bg-[#090d16]/60 p-3">
              {BREAKDOWN_ROWS.map((b) => {
                const v = clamp100(ranked.breakdown[b.key]);
                return (
                  <div key={b.key} className="flex items-center gap-3 text-xs">
                    <span className="w-24 shrink-0 text-slate-400">{b.label}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                      <div
                        className="h-full rounded-full transition-[width] duration-500"
                        style={{ width: `${v}%`, background: b.color, boxShadow: `0 0 8px ${b.color}88` }}
                      />
                    </div>
                    <span className="w-8 text-right font-bold tabular-nums text-slate-200">{Math.round(v)}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* stats */}
          {statRows.length > 0 && (
            <section>
              <SectionTitle icon={<Zap size={14} />}>능력치 · 18레벨 기준</SectionTitle>
              {ranked.adaptiveLabelKo && (
                <p className="mb-2 text-sm font-bold text-violet-300">{ranked.adaptiveLabelKo}</p>
              )}
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {statRows.filter(r => r.key !== "adaptiveForce" || r.changed).map((r) => {
                  const up = r.changed && r.prev !== undefined && r.cur > r.prev;
                  const color = up ? "#22c55e" : "#ef4444";
                  return (
                    <div
                      key={r.key}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#24304a] bg-[#101726] px-3 py-1.5 text-xs"
                    >
                      <span className="text-slate-400">{STAT_LABEL_KO[r.key]}{item.uniqueStats?.includes(r.key) && " (고유)"}</span>
                      {r.changed && r.prev !== undefined ? (
                        <span className="flex items-center gap-1 tabular-nums">
                          <span className="text-slate-500 line-through">{formatStat(r.key, r.prev)}</span>
                          <ArrowRight size={11} style={{ color }} />
                          <span className="font-bold" style={{ color }}>
                            {formatStat(r.key, r.cur)} {up ? "▲" : "▼"}
                          </span>
                        </span>
                      ) : (
                        <span className="font-bold tabular-nums text-slate-100">{formatStat(r.key, r.cur)}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* passives */}
          {item.passives.length > 0 && (
            <section>
              <SectionTitle icon={<Sparkles size={14} />}>고유 효과</SectionTitle>
              <div className="space-y-2">
                {item.passives.map((p) => (
                  <div key={p.id} className="rounded-xl border border-[#24304a] bg-[#101726] p-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-100">{p.nameKo}</span>
                      {p.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded-full border border-sky-400/30 bg-sky-400/10 px-2 py-[1px] text-[10px] font-bold text-sky-300"
                        >
                          {PASSIVE_TAG_KO[t] ?? t}
                        </span>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{p.descriptionKo}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* reasons */}
          {ranked.reasonsKo.length > 0 && (
            <section>
              <SectionTitle icon={<Sparkles size={14} />}>시너지 분석</SectionTitle>
              <ul className="space-y-1.5 rounded-xl border border-sky-400/20 bg-sky-400/[0.04] p-3">
                {ranked.reasonsKo.map((r, i) => (
                  <li key={i} className="flex gap-2 text-xs leading-relaxed text-slate-300">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-sky-400" />
                    {r}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* patch */}
          {hasPatchSection && (
            <section>
              <SectionTitle icon={<FileText size={14} />}>패치 변동</SectionTitle>
              <div className="space-y-2 rounded-xl border border-[#24304a] bg-[#090d16]/60 p-3">
                {delta && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {delta.isNew ? (
                      <span className="rounded-md bg-sky-400 px-2 py-0.5 font-black text-[#04121f]">NEW · 신규 진입</span>
                    ) : (
                      <>
                        {delta.prevTier && (
                          <>
                            <span
                              className="rounded-md px-2 py-0.5 font-black"
                              style={{ background: TIER_STYLE[delta.prevTier].gradient, color: TIER_STYLE[delta.prevTier].text }}
                            >
                              {delta.prevTier}
                            </span>
                            <ArrowRight size={13} className="text-slate-500" />
                            <span
                              className="rounded-md px-2 py-0.5 font-black"
                              style={{ background: tierStyle.gradient, color: tierStyle.text }}
                            >
                              {ranked.tier}
                            </span>
                          </>
                        )}
                        {Math.abs(delta.scoreDiff) >= 1 && (
                          <span
                            className="font-bold tabular-nums"
                            style={{ color: delta.scoreDiff > 0 ? "#22c55e" : "#ef4444" }}
                          >
                            {delta.scoreDiff > 0 ? "▲ +" : "▼ "}
                            {Math.round(delta.scoreDiff)}점
                          </span>
                        )}
                        <span className="text-slate-500">이전 패치 대비</span>
                      </>
                    )}
                  </div>
                )}
                {item.patchSummaryKo && <p className="text-xs leading-relaxed text-slate-300">{item.patchSummaryKo}</p>}
                {matchedNotes.map((n, i) => {
                  const m = PATCH_CHANGE_META[n.changeType];
                  return (
                    <div key={i} className="rounded-lg border border-[#24304a] bg-[#101726] p-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <span
                          className="rounded px-1.5 py-[1px] text-[10px]"
                          style={{ color: m.color, background: `${m.color}1f`, border: `1px solid ${m.color}55` }}
                        >
                          {m.icon} {m.label}
                        </span>
                        <span className="text-slate-200">{n.targetNameKo}</span>
                      </div>
                      {n.details.length > 0 && (
                        <ul className="mt-1.5 space-y-0.5">
                          {n.details.map((d, j) => (
                            <li key={j} className="flex gap-1.5 text-[11px] leading-relaxed text-slate-400">
                              <span className="text-slate-600">·</span>
                              {d}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
