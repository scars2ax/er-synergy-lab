"use client";

import { useMemo, useState } from "react";
import { ChevronDown, RotateCcw, SlidersHorizontal } from "lucide-react";
import type { ArchetypeDefinition, StatKey } from "@/engine";
import { STAT_SHORT_KO, cx } from "@/lib/ui";

export interface ArchetypeControlsProps {
  archetypes: ArchetypeDefinition[]; // from engine getCharacterArchetypes(character); meta default has isMetaDefault
  selectedId: string;
  onSelect: (id: string) => void;
  /** effective normalized weights the engine actually used (result.archetype.statWeights) */
  effectiveWeights: Partial<Record<StatKey, number>>;
  /** null = no custom override */
  customWeights: Partial<Record<StatKey, number>> | null;
  onCustomWeightsChange: (w: Partial<Record<StatKey, number>> | null) => void;
}

type Weights = Partial<Record<StatKey, number>>;

const ACCENT = "#38bdf8";

const ID_EMOJI: Record<string, string> = {
  full_skill_amp: "🔥",
  as_skill_amp: "⚡",
  cdr_utility: "❄️",
  hp_amp_bruiser: "🛡️",
  crit_aa: "🎯",
  pen_assassin: "🗡️",
  sustain_fighter: "🩸",
  custom: "🧪",
};

const STYLE_EMOJI: Record<ArchetypeDefinition["combatStyle"], string> = {
  burst: "🔥",
  aa_dps: "⚡",
  sustained: "⚡",
  utility: "❄️",
  bruiser: "🛡️",
};

function archetypeEmoji(a: ArchetypeDefinition): string {
  return ID_EMOJI[a.id] ?? STYLE_EMOJI[a.combatStyle] ?? "✨";
}

const SLIDER_GROUPS: { label: string; keys: StatKey[]; color: string }[] = [
  { label: "스증", keys: ["skillAmp", "skillAmpRatio"], color: "#c084fc" },
  { label: "공속", keys: ["attackSpeedRatio"], color: "#fbbf24" },
  { label: "체력", keys: ["maxHp"], color: "#34d399" },
  { label: "쿨감", keys: ["cooldownReduction"], color: "#38bdf8" },
  { label: "방관/관통", keys: ["penetrationDefense", "penetrationDefenseRatio"], color: "#f97316" },
  { label: "방어/생존", keys: ["defense", "lifeSteal", "tenacity", "hpRegenRatio"], color: "#60a5fa" },
  { label: "치명타", keys: ["criticalStrikeChance", "attackPower"], color: "#fb7185" },
  { label: "이속", keys: ["moveSpeed"], color: "#2dd4bf" },
];

/** Normalize so the largest weight maps to 1. */
function normalize(w: Weights): Weights {
  let max = 0;
  for (const v of Object.values(w)) if (typeof v === "number" && v > max) max = v;
  const out: Weights = {};
  for (const [k, v] of Object.entries(w) as [StatKey, number | undefined][]) {
    if (typeof v !== "number") continue;
    out[k] = max > 0 ? v / max : 0;
  }
  return out;
}

function topWeights(w: Weights, n: number): { key: StatKey; value: number }[] {
  const norm = normalize(w);
  return (Object.entries(norm) as [StatKey, number][])
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([key, value]) => ({ key, value }));
}

function ArchetypeCard({
  archetype,
  selected,
  onClick,
}: {
  archetype: ArchetypeDefinition;
  selected: boolean;
  onClick: () => void;
}) {
  const color = archetype.badgeColor;
  const top = useMemo(() => topWeights(archetype.statWeights, 3), [archetype.statWeights]);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cx(
        "group relative flex h-full flex-col gap-2 overflow-hidden rounded-xl border bg-[#101726] p-3 text-left transition-all duration-200",
        selected
          ? "border-[#38bdf8] ring-2 ring-[#38bdf8]/70"
          : "border-[#24304a] hover:-translate-y-0.5 hover:border-[#38bdf8]/50",
      )}
      style={{
        borderLeft: `3px solid ${color}`,
        boxShadow: selected
          ? `0 0 22px rgba(56,189,248,.35), inset 0 0 30px ${color}14`
          : `inset 12px 0 24px -16px ${color}88`,
        background: selected
          ? `linear-gradient(135deg, ${color}1f 0%, #101726 55%)`
          : `linear-gradient(135deg, ${color}0d 0%, #101726 50%)`,
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg"
          style={{ background: `${color}22`, boxShadow: `inset 0 0 0 1px ${color}55` }}
          aria-hidden
        >
          {archetypeEmoji(archetype)}
        </span>
        {archetype.isMetaDefault ? (
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-black"
            style={{ color: "#0b1120", background: "linear-gradient(90deg,#fde047,#f59e0b)" }}
          >
            정석 메타
          </span>
        ) : (
          <span className="rounded-full border border-[#24304a] px-2 py-0.5 text-[10px] font-bold text-slate-400">
            실험 빌드
          </span>
        )}
      </div>

      <div className="min-w-0">
        <div className={cx("truncate text-sm font-extrabold", selected ? "text-white" : "text-slate-200")}>
          {archetype.nameKo}
        </div>
        <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-400">{archetype.taglineKo}</div>
      </div>

      <div className="mt-auto space-y-1">
        {top.map(({ key, value }) => (
          <div key={key} className="flex items-center gap-1.5">
            <span className="w-9 shrink-0 text-[10px] font-semibold text-slate-500">{STAT_SHORT_KO[key]}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#1e293b]">
              <span
                className="block h-full rounded-full"
                style={{ width: `${Math.round(value * 100)}%`, background: `linear-gradient(90deg, ${color}99, ${color})` }}
              />
            </span>
          </div>
        ))}
      </div>
    </button>
  );
}

export default function ArchetypeControls({
  archetypes,
  selectedId,
  onSelect,
  effectiveWeights,
  customWeights,
  onCustomWeightsChange,
}: ArchetypeControlsProps) {
  const [open, setOpen] = useState(false);

  const ordered = useMemo(() => {
    const meta = archetypes.filter((a) => a.isMetaDefault);
    const rest = archetypes.filter((a) => !a.isMetaDefault);
    return [...meta, ...rest];
  }, [archetypes]);

  // Engine weights are absolute 0..1 values — show them as-is so moving one slider never rescales the others.
  const displayed = useMemo(() => {
    const src = customWeights ?? effectiveWeights;
    const out: Weights = {};
    for (const [k, v] of Object.entries(src) as [StatKey, number | undefined][]) {
      if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.min(1, Math.max(0, v));
    }
    return out;
  }, [customWeights, effectiveWeights]);
  const isCustom = customWeights !== null;

  const handleSlider = (keys: StatKey[], value: number) => {
    const next: Weights = { ...displayed };
    for (const k of keys) next[k] = value / 100;
    onCustomWeightsChange(next);
  };

  return (
    <section className="hud-panel space-y-3 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="hud-title">
            <span aria-hidden>🎮</span> 플레이스타일
          </div>
          <div className="hud-sub">클릭 한 번으로 빌드 방향 전환</div>
        </div>
        {isCustom && (
          <span className="pulse-ring rounded-full border border-[#38bdf8]/70 bg-[#38bdf8]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#38bdf8]">
            커스텀 적용 중
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
        {ordered.map((a) => (
          <ArchetypeCard key={a.id} archetype={a} selected={a.id === selectedId} onClick={() => onSelect(a.id)} />
        ))}
      </div>

      <div className="rounded-xl border border-[#24304a] bg-[#090d16]/60">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
        >
          <span className="flex items-center gap-2 text-xs font-bold text-slate-300">
            <SlidersHorizontal className="h-4 w-4 text-[#38bdf8]" />
            세부 스탯 가중치 커스텀 슬라이더
          </span>
          <ChevronDown className={cx("h-4 w-4 text-slate-500 transition-transform", open && "rotate-180")} />
        </button>

        {open && (
          <div className="fade-in space-y-3 border-t border-[#24304a] px-3 pb-3 pt-3">
            <div className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
              {SLIDER_GROUPS.map((g) => {
                const value = Math.round((displayed[g.keys[0]] ?? 0) * 100);
                const pct = Math.max(0, Math.min(100, value));
                return (
                  <label key={g.label} className="block">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                        <span className="h-2 w-2 rounded-full" style={{ background: g.color }} />
                        {g.label}
                      </span>
                      <span className="text-xs font-bold tabular-nums" style={{ color: pct > 0 ? ACCENT : "#64748b" }}>
                        {pct}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={pct}
                      onChange={(e) => handleSlider(g.keys, Number(e.target.value))}
                      className="hud-range w-full"
                      style={{
                        background: `linear-gradient(90deg, ${g.color} 0%, ${ACCENT} ${pct}%, #1e293b ${pct}%, #1e293b 100%)`,
                      }}
                      aria-label={`${g.label} 가중치`}
                    />
                  </label>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="hud-sub">최대 가중치 = 100 기준</span>
              <button
                type="button"
                onClick={() => onCustomWeightsChange(null)}
                disabled={!isCustom}
                className="flex items-center gap-1.5 rounded-lg border border-[#24304a] px-2.5 py-1 text-[11px] font-bold text-slate-300 transition-colors hover:border-[#38bdf8]/60 hover:text-[#38bdf8] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                프리셋 초기화
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
