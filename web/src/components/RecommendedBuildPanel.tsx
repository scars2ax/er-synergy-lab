"use client";

import type { BuildAnalysisResult, ItemPassive, ItemSlot, RankedItem, StatKey } from "@/engine";
import { Crosshair, Flame, Gauge, HeartPulse, PackageOpen, Shield, Sparkles, Swords, Zap } from "lucide-react";
import ItemIcon from "./ItemIcon";
import {
  PASSIVE_TAG_KO,
  SLOT_LABEL_KO,
  SLOT_ORDER,
  STAT_SHORT_KO,
  TIER_STYLE,
  cx,
  formatStat,
} from "@/lib/ui";

export interface RecommendedBuildPanelProps {
  result: BuildAnalysisResult;
  title: string;
  onItemClick: (ranked: RankedItem) => void;
}

/* ---------------- helpers (local) ---------------- */

/** Fallback priority when archetype weights tie / are missing. */
const STAT_PRIORITY: StatKey[] = [
  "skillAmp",
  "attackPower",
  "skillAmpRatio",
  "attackSpeedRatio",
  "criticalStrikeChance",
  "cooldownReduction",
  "penetrationDefenseRatio",
  "penetrationDefense",
  "maxHp",
  "defense",
  "lifeSteal",
  "moveSpeed",
  "tenacity",
  "hpRegenRatio",
  "attackRange",
];

function topStats(
  stats: Partial<Record<StatKey, number>>,
  weights: Partial<Record<StatKey, number>>,
  n: number,
): [StatKey, number][] {
  const entries = (Object.entries(stats) as [StatKey, number | undefined][]).filter(
    (e): e is [StatKey, number] => typeof e[1] === "number" && e[1] !== 0,
  );
  entries.sort((a, b) => {
    const wd = (weights[b[0]] ?? 0) - (weights[a[0]] ?? 0);
    if (wd !== 0) return wd;
    return STAT_PRIORITY.indexOf(a[0]) - STAT_PRIORITY.indexOf(b[0]);
  });
  return entries.slice(0, n);
}

function fmtInt(v: number): string {
  if (!Number.isFinite(v)) return "0";
  return Math.round(v).toLocaleString("ko-KR");
}

function clampPct(v: number, max: number): number {
  if (!Number.isFinite(v) || max <= 0) return 0;
  return Math.max(0, Math.min(100, (v / max) * 100));
}

/* ---------------- sub components ---------------- */

function TierChip({ tier, score }: { tier: RankedItem["tier"]; score: number }) {
  const t = TIER_STYLE[tier];
  return (
    <div className="flex items-center gap-1.5">
      <span
        className="inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-[11px] font-black"
        style={{ background: t.gradient, color: t.text, boxShadow: `0 0 10px ${t.glow}` }}
        title={t.label}
      >
        {tier}
      </span>
      <span className="text-[11px] font-bold tabular-nums text-slate-300">{Math.round(score)}</span>
    </div>
  );
}

function SlotCard({
  slot,
  ranked,
  weights,
  onClick,
  index,
}: {
  slot: ItemSlot;
  ranked: RankedItem | null;
  weights: Partial<Record<StatKey, number>>;
  onClick: (r: RankedItem) => void;
  index: number;
}) {
  if (!ranked) {
    return (
      <div
        className="fade-in flex min-h-[220px] flex-col items-center rounded-xl border border-dashed border-[#2b3a57] bg-[#0b1120]/60 p-3"
        style={{ animationDelay: `${index * 40}ms` }}
      >
        <span className="text-[11px] font-bold tracking-wide text-slate-500">{SLOT_LABEL_KO[slot]}</span>
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-slate-600">
          <PackageOpen className="h-8 w-8" />
          <span className="text-xs font-semibold">추천 없음</span>
        </div>
      </div>
    );
  }

  const { item } = ranked;
  const tierGlow = TIER_STYLE[ranked.tier].glow;
  const { adaptiveForce, ...fixed } = item.stats;
  const stats = topStats(fixed, weights, adaptiveForce ? 2 : 3);

  return (
    <button
      type="button"
      onClick={() => onClick(ranked)}
      className="group fade-in relative flex min-h-[220px] flex-col items-center gap-2 rounded-xl border border-[#24304a] bg-gradient-to-b from-[#172033] to-[#0d1424] p-3 text-left transition-all duration-200 hover:-translate-y-1 hover:border-[#38bdf8]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
      style={{ animationDelay: `${index * 40}ms` }}
      title={[ranked.adaptiveLabelKo, ...ranked.reasonsKo].filter(Boolean).join("\n")}
    >
      {/* hover glow */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        style={{ boxShadow: `0 0 0 1px ${tierGlow}, 0 10px 28px -8px ${tierGlow}` }}
      />
      <div className="flex w-full items-center justify-between">
        <span className="text-[11px] font-bold tracking-wide text-slate-400">{SLOT_LABEL_KO[slot]}</span>
        <TierChip tier={ranked.tier} score={ranked.score} />
      </div>

      <ItemIcon
        item={item}
        size={72}
        showGradeRibbon
        className="transition-transform duration-200 group-hover:scale-105"
      />

      <div className="line-clamp-2 w-full text-center text-[13px] font-bold leading-tight text-slate-100">
        {item.nameKo}
      </div>

      {ranked.adaptiveLabelKo && (
        <span className="text-center text-[11px] font-bold text-violet-300">{ranked.adaptiveLabelKo}</span>
      )}
      {stats.length > 0 && (
        <div className="flex w-full flex-wrap justify-center gap-1">
          {stats.map(([k, v]) => (
            <span
              key={k}
              className="rounded-md border border-[#24304a] bg-[#0b1120] px-1.5 py-[1px] text-[10px] font-semibold text-slate-300"
            >
              <span className="text-slate-500">{STAT_SHORT_KO[k]}</span>{" "}
              <span className="text-[#7dd3fc]">{formatStat(k, v)}</span>
            </span>
          ))}
        </div>
      )}

      {item.passives.length > 0 && (
        <div className="mt-auto flex w-full flex-wrap justify-center gap-1">
          {item.passives.slice(0, 3).map((p) => (
            <span
              key={p.id}
              title={p.descriptionKo}
              className="max-w-full truncate rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-[1px] text-[10px] font-semibold text-amber-200"
            >
              {p.nameKo}
            </span>
          ))}
        </div>
      )}
    </button>
  );
}

function KpiGauge({
  label,
  value,
  max,
  color,
  icon,
  unit,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
  icon: React.ReactNode;
  unit?: string;
}) {
  const pct = clampPct(value, max);
  return (
    <div className="rounded-xl border border-[#24304a] bg-[#0b1120]/70 p-3">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
        <span style={{ color }}>{icon}</span>
        {label}
      </div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="text-2xl font-black tabular-nums tracking-tight text-white" style={{ textShadow: `0 0 14px ${color}55` }}>
          {fmtInt(value)}
        </span>
        {unit && <span className="text-[11px] font-semibold text-slate-500">{unit}</span>}
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#1e293b]">
        <div
          className="h-full rounded-full transition-[width] duration-500 ease-out"
          style={{
            width: `${pct}%`,
            background: `linear-gradient(90deg, ${color}99, ${color})`,
            boxShadow: `0 0 10px ${color}aa`,
          }}
        />
      </div>
    </div>
  );
}

function StatPill({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg border border-[#24304a] bg-[#101726] px-2.5 py-1.5">
      <span className="text-[11px] font-semibold text-slate-500">{label}</span>
      <span className="text-[13px] font-black tabular-nums" style={{ color: accent ?? "#e2e8f0" }}>
        {value}
      </span>
    </div>
  );
}

function PassiveBadge({ p }: { p: ItemPassive }) {
  return (
    <div
      title={p.descriptionKo}
      className="pop-in flex items-center gap-1.5 rounded-lg border border-[#38bdf8]/25 bg-[#38bdf8]/[0.07] px-2 py-1"
    >
      <Sparkles className="h-3 w-3 text-[#38bdf8]" />
      <span className="text-[12px] font-bold text-slate-100">{p.nameKo}</span>
      {p.tags.slice(0, 2).map((t) => (
        <span key={t} className="rounded bg-[#172033] px-1 text-[9px] font-semibold text-slate-400">
          {PASSIVE_TAG_KO[t] ?? t}
        </span>
      ))}
    </div>
  );
}

/* ---------------- main ---------------- */

export default function RecommendedBuildPanel({ result, title, onItemClick }: RecommendedBuildPanelProps) {
  const { archetype, recommendedLoadout: lo } = result;
  const ts = lo.totalStats ?? {};
  const weights = archetype.statWeights ?? {};

  const statPills: { label: string; value: string; accent?: string }[] = [
    {
      label: "총 스증",
      value: `${fmtInt(ts.skillAmp ?? 0)}${ts.skillAmpRatio ? ` (${formatStat("skillAmpRatio", ts.skillAmpRatio)})` : ""}`,
      accent: "#c084fc",
    },
    { label: "추가 공격력", value: fmtInt(ts.attackPower ?? 0), accent: "#fb7185" },
    { label: "공속", value: formatStat("attackSpeedRatio", ts.attackSpeedRatio ?? 0), accent: "#fbbf24" },
    { label: "쿨감", value: formatStat("cooldownReduction", ts.cooldownReduction ?? 0), accent: "#38bdf8" },
    { label: "체력", value: fmtInt(ts.maxHp ?? 0), accent: "#4ade80" },
    { label: "방어", value: fmtInt(ts.defense ?? 0), accent: "#60a5fa" },
  ];

  return (
    <section className="hud-panel p-4 sm:p-5">
      {/* header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="hud-title">
          <Swords className="h-4 w-4 text-[#38bdf8]" />
          {title}
        </h2>
        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
          style={{
            color: archetype.badgeColor,
            borderColor: `${archetype.badgeColor}66`,
            background: `${archetype.badgeColor}1a`,
            boxShadow: `0 0 12px -4px ${archetype.badgeColor}`,
          }}
          title={archetype.taglineKo}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: archetype.badgeColor }} />
          {archetype.nameKo}
        </span>
      </div>

      {/* 5-slot strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {SLOT_ORDER.map((slot, i) => (
          <SlotCard key={slot} slot={slot} ranked={lo[slot]} weights={weights} onClick={onItemClick} index={i} />
        ))}
      </div>

      {/* KPI */}
      <div className="mt-5">
        <div className="mb-2 flex items-center gap-1.5 text-[12px] font-bold text-slate-300">
          <Gauge className="h-3.5 w-3.5 text-[#38bdf8]" />
          전투 시뮬레이션 · 18레벨 추정치
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <KpiGauge
            label="콤보 기대 피해량"
            value={lo.expectedComboDamage}
            max={6000}
            color="#f43f5e"
            icon={<Flame className="h-3.5 w-3.5" />}
          />
          <KpiGauge
            label="15초 지속 DPS"
            value={lo.expectedSustainedDps}
            max={1500}
            color="#f59e0b"
            icon={<Zap className="h-3.5 w-3.5" />}
            unit="/s"
          />
          <KpiGauge
            label="실질 체력 EHP"
            value={lo.effectiveHp}
            max={12000}
            color="#22c55e"
            icon={<HeartPulse className="h-3.5 w-3.5" />}
          />
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {statPills.map((s) => (
            <StatPill key={s.label} {...s} />
          ))}
        </div>
      </div>

      {/* active passives */}
      <div className="mt-4">
        <div className="mb-2 flex items-center gap-1.5 text-[12px] font-bold text-slate-300">
          <Crosshair className="h-3.5 w-3.5 text-amber-400" />
          발동 고유 효과
          <span className="hud-sub">({lo.activePassives?.length ?? 0})</span>
        </div>
        {lo.activePassives && lo.activePassives.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {lo.activePassives.map((p, i) => (
              <PassiveBadge key={`${p.id}-${i}`} p={p} />
            ))}
          </div>
        ) : (
          <div className={cx("flex items-center gap-1.5 text-[12px] text-slate-500")}>
            <Shield className="h-3.5 w-3.5" />
            발동되는 고유 효과 없음
          </div>
        )}
      </div>
    </section>
  );
}
