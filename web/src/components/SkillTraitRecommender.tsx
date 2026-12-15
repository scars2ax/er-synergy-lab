"use client";

import { useMemo, useState } from "react";
import type {
  CharacterData,
  RankedTrait,
  SkillKey,
  SkillRecommendation,
  TraitGroup,
  TraitRecommendation,
} from "@/engine";
import { ChevronDown, ChevronRight, GitBranch, ListOrdered, Repeat } from "lucide-react";
import GameImage from "./GameImage";
import { SKILL_KEY_COLOR, TRAIT_GROUP_COLOR, TRAIT_GROUP_KO, cx } from "@/lib/ui";

export interface SkillTraitRecommenderProps {
  character: CharacterData;
  skill: SkillRecommendation;
  trait: TraitRecommendation;
  onAlternativeCoreClick?: (t: RankedTrait) => void;
}

/* ---------------- helpers ---------------- */

const KEY_ROWS: SkillKey[] = ["Q", "W", "E", "R"];

function Keycap({ k, className }: { k: SkillKey; className?: string }) {
  return (
    <span className={cx("keycap", className)} style={{ background: SKILL_KEY_COLOR[k] }}>
      {k}
    </span>
  );
}

/* ---------------- skill card ---------------- */

function SkillCard({ character, skill }: { character: CharacterData; skill: SkillRecommendation }) {
  const iconFor = useMemo(() => {
    const map = new Map<SkillKey, { iconUrl: string; nameKo: string }>();
    for (const s of character.skills ?? []) map.set(s.key, { iconUrl: s.iconUrl, nameKo: s.nameKo });
    for (const b of skill.skillBreakdowns ?? []) {
      if (b.iconUrl || !map.has(b.key)) map.set(b.key, { iconUrl: b.iconUrl, nameKo: b.nameKo });
    }
    return (k: SkillKey) => map.get(k) ?? { iconUrl: "", nameKo: k };
  }, [character.skills, skill.skillBreakdowns]);

  const breakdowns = useMemo(() => {
    const list = [...(skill.skillBreakdowns ?? [])];
    const maxRaw = Math.max(0, ...list.map((b) => b.contributionPct));
    const scale = maxRaw > 0 && maxRaw <= 1 ? 100 : 1; // accept 0..1 or 0..100
    return list
      .map((b) => ({ ...b, pct: Math.max(0, Math.min(100, b.contributionPct * scale)) }))
      .sort((a, b) => b.pct - a.pct);
  }, [skill.skillBreakdowns]);

  const order18 = (skill.fullOrder18 ?? []).slice(0, 18);
  const rows: SkillKey[] = order18.includes("P") ? [...KEY_ROWS, "P"] : KEY_ROWS;
  const levels = Array.from({ length: 18 }, (_, i) => i + 1);

  return (
    <div className="hud-panel flex flex-col gap-4 p-4 sm:p-5">
      <h3 className="hud-title">
        <ListOrdered className="h-4 w-4 text-[#38bdf8]" />
        추천 스킬 마스터 순서
      </h3>

      {/* master order flow */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {skill.masterOrder.map((k, i) => {
          const s = iconFor(k);
          return (
            <div key={`${k}-${i}`} className="flex items-center gap-1.5 sm:gap-2">
              <div
                className="pop-in relative h-14 w-14 rounded-xl"
                style={{
                  animationDelay: `${i * 60}ms`,
                  boxShadow: `0 0 0 1.5px ${SKILL_KEY_COLOR[k]}, 0 0 16px -4px ${SKILL_KEY_COLOR[k]}`,
                }}
              >
                <GameImage
                  src={s.iconUrl}
                  alt={s.nameKo}
                  fallbackText={k}
                  accent={SKILL_KEY_COLOR[k]}
                  rounded="rounded-xl"
                  className="h-full w-full"
                />
                <Keycap k={k} className="absolute -bottom-1.5 -right-1.5" />
              </div>
              {i < skill.masterOrder.length - 1 && <ChevronRight className="h-4 w-4 text-slate-500" />}
            </div>
          );
        })}
      </div>

      {/* contribution rows */}
      {breakdowns.length > 0 && (
        <div className="flex flex-col gap-2">
          {breakdowns.map((b) => {
            const icon = b.iconUrl || iconFor(b.key).iconUrl;
            const color = SKILL_KEY_COLOR[b.key];
            return (
              <div key={b.key} className="flex items-start gap-2.5">
                <GameImage
                  src={icon}
                  alt={b.nameKo}
                  fallbackText={b.key}
                  accent={color}
                  rounded="rounded-md"
                  className="mt-0.5 h-8 w-8"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Keycap k={b.key} />
                    <span className="truncate text-[13px] font-bold text-slate-100">{b.nameKo}</span>
                    <span className="ml-auto text-[12px] font-black tabular-nums" style={{ color }}>
                      {Math.round(b.pct)}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#1e293b]">
                    <div
                      className="h-full rounded-full transition-[width] duration-500"
                      style={{ width: `${b.pct}%`, background: color, boxShadow: `0 0 8px ${color}99` }}
                    />
                  </div>
                  {b.reasonKo && <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">{b.reasonKo}</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 1~18 level matrix */}
      {order18.length > 0 && (
        <div className="scrollbar-thin -mx-1 overflow-x-auto px-1 pb-1">
          <table className="border-separate border-spacing-[3px] text-[10px]">
            <thead>
              <tr>
                <th className="w-6" />
                {levels.map((lv) => (
                  <th key={lv} className="w-6 text-center font-semibold text-slate-500 tabular-nums">
                    {lv}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((k) => (
                <tr key={k}>
                  <td className="pr-1">
                    <Keycap k={k} className="h-5! min-w-5! text-[10px]!" />
                  </td>
                  {levels.map((lv) => {
                    const on = order18[lv - 1] === k;
                    return (
                      <td key={lv} className="p-0">
                        <div
                          className={cx(
                            "flex h-6 w-6 items-center justify-center rounded-[5px] font-black tabular-nums",
                            on ? "text-[#0b1120]" : "bg-[#0b1120] ring-1 ring-inset ring-[#1c2740]",
                          )}
                          style={on ? { background: SKILL_KEY_COLOR[k], boxShadow: `0 0 8px -1px ${SKILL_KEY_COLOR[k]}` } : undefined}
                        >
                          {on ? lv : ""}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {skill.summaryKo && <p className="line-clamp-2 text-[12px] text-slate-400">{skill.summaryKo}</p>}
    </div>
  );
}

/* ---------------- trait card ---------------- */

function SubNode({ rt, size = 52 }: { rt: RankedTrait; size?: number }) {
  const color = TRAIT_GROUP_COLOR[rt.trait.group];
  const tip = [rt.trait.nameKo, rt.trait.descriptionKo, rt.reasonKo].filter(Boolean).join("\n");
  return (
    <div className="group flex w-[76px] flex-col items-center gap-1" title={tip}>
      <div
        className="rounded-full p-[2px] transition-transform duration-200 group-hover:scale-110"
        style={{ background: `${color}`, boxShadow: `0 0 12px -2px ${color}` }}
      >
        <GameImage
          src={rt.trait.iconUrl}
          alt={rt.trait.nameKo}
          accent={color}
          rounded="rounded-full"
          className="bg-[#0b1120]"
          style={{ width: size, height: size }}
          title={tip}
        />
      </div>
      <span className="line-clamp-2 text-center text-[11px] font-semibold leading-tight text-slate-200">
        {rt.trait.nameKo}
      </span>
    </div>
  );
}

function SubRow({ label, group, list }: { label: string; group: TraitGroup; list: RankedTrait[] }) {
  const color = TRAIT_GROUP_COLOR[group];
  return (
    <div className="relative flex flex-col items-center gap-2 rounded-xl border border-[#24304a] bg-[#0b1120]/60 px-2 pb-3 pt-2">
      {/* connector stub up to trunk */}
      <span aria-hidden className="absolute -top-3 left-1/2 h-3 w-px -translate-x-1/2" style={{ background: `${color}88` }} />
      <span className="text-[11px] font-bold" style={{ color }}>
        {label}
      </span>
      {list.length > 0 ? (
        <div className="flex flex-wrap justify-center gap-1">
          {list.map((rt) => (
            <SubNode key={rt.trait.code} rt={rt} />
          ))}
        </div>
      ) : (
        <span className="py-3 text-[11px] text-slate-600">—</span>
      )}
    </div>
  );
}

function TraitCard({
  trait,
  onAlternativeCoreClick,
}: {
  trait: TraitRecommendation;
  onAlternativeCoreClick?: (t: RankedTrait) => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const core = trait.core;
  const coreColor = TRAIT_GROUP_COLOR[core.trait.group];
  const secColor = TRAIT_GROUP_COLOR[trait.secondaryGroup];
  const maxScore = Math.max(core.score, ...trait.alternativeCores.map((a) => a.score), 1);

  return (
    <div className="hud-panel flex flex-col gap-4 p-4 sm:p-5">
      <h3 className="hud-title">
        <GitBranch className="h-4 w-4 text-[#38bdf8]" />
        추천 특성
      </h3>

      {/* core emblem */}
      <div className="flex flex-col items-center text-center">
        <div
          className="pop-in relative rounded-full p-[3px]"
          style={{
            background: `conic-gradient(from 180deg, ${coreColor}, ${coreColor}55, ${coreColor})`,
            boxShadow: `0 0 0 4px ${coreColor}22, 0 0 28px -2px ${coreColor}`,
          }}
          title={core.trait.descriptionKo}
        >
          <GameImage
            src={core.trait.iconUrl}
            alt={core.trait.nameKo}
            accent={coreColor}
            rounded="rounded-full"
            className="h-[84px] w-[84px] bg-[#0b1120]"
            title={core.trait.descriptionKo}
          />
        </div>
        <div className="mt-2 flex items-center gap-1.5">
          <span className="text-[15px] font-black text-white">{core.trait.nameKo}</span>
          <span
            className="rounded-full px-2 py-[1px] text-[10px] font-bold"
            style={{ color: coreColor, background: `${coreColor}1f`, border: `1px solid ${coreColor}55` }}
          >
            {TRAIT_GROUP_KO[core.trait.group]}
          </span>
        </div>
        {core.reasonKo && <p className="mt-1 line-clamp-2 max-w-sm text-[11px] text-slate-400">{core.reasonKo}</p>}

        {/* trunk connector */}
        <span aria-hidden className="mt-2 h-4 w-px" style={{ background: `${coreColor}99` }} />
      </div>

      {/* branches */}
      <div className="relative -mt-4 pt-3">
        <span
          aria-hidden
          className="absolute left-1/4 right-1/4 top-0 h-px"
          style={{ background: `linear-gradient(90deg, ${coreColor}99, ${secColor}99)` }}
        />
        <div className="grid grid-cols-2 gap-2.5">
          <SubRow label="주 특성 보조" group={trait.primaryGroup} list={trait.primarySubs} />
          <SubRow
            label={`부 특성 (${TRAIT_GROUP_KO[trait.secondaryGroup]})`}
            group={trait.secondaryGroup}
            list={trait.secondarySubs}
          />
        </div>
      </div>

      {/* alternatives */}
      {trait.alternativeCores.length > 0 && (
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-[12px] font-bold text-slate-300">
            <Repeat className="h-3.5 w-3.5 text-slate-400" />
            대안 핵심 특성
          </div>
          <div className="flex flex-col gap-1.5">
            {trait.alternativeCores.map((alt) => {
              const c = TRAIT_GROUP_COLOR[alt.trait.group];
              const open = expanded === alt.trait.code;
              const altPct = (alt.score / maxScore) * 100;
              const corePct = (core.score / maxScore) * 100;
              return (
                <button
                  key={alt.trait.code}
                  type="button"
                  onClick={() => {
                    setExpanded(open ? null : alt.trait.code);
                    onAlternativeCoreClick?.(alt);
                  }}
                  className={cx(
                    "rounded-lg border bg-[#0b1120]/70 p-2 text-left transition-colors",
                    open ? "border-[#38bdf8]/50" : "border-[#24304a] hover:border-[#38bdf8]/35",
                  )}
                  aria-expanded={open}
                >
                  <div className="flex items-center gap-2">
                    <GameImage
                      src={alt.trait.iconUrl}
                      alt={alt.trait.nameKo}
                      accent={c}
                      rounded="rounded-full"
                      className="h-9 w-9"
                      style={{ boxShadow: `0 0 0 1.5px ${c}` }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-bold text-slate-100">{alt.trait.nameKo}</span>
                        <span className="text-[10px] font-semibold" style={{ color: c }}>
                          {TRAIT_GROUP_KO[alt.trait.group]}
                        </span>
                        <span className="ml-auto text-[11px] font-black tabular-nums text-slate-300">
                          {Math.round(alt.score)}
                          <span className="font-semibold text-slate-600"> / {Math.round(core.score)}</span>
                        </span>
                      </div>
                      <div className="relative mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#1e293b]">
                        <div className="h-full rounded-full" style={{ width: `${altPct}%`, background: c }} />
                        {/* core score marker */}
                        <span
                          aria-hidden
                          className="absolute top-0 h-full w-[2px] bg-white/80"
                          style={{ left: `calc(${corePct}% - 1px)` }}
                          title="추천 핵심 점수"
                        />
                      </div>
                    </div>
                    <ChevronDown
                      className={cx("h-4 w-4 shrink-0 text-slate-500 transition-transform", open && "rotate-180")}
                    />
                  </div>
                  {open && (
                    <div className="fade-in mt-2 space-y-1 border-t border-[#24304a] pt-2 text-[11px]">
                      {alt.reasonKo && <p className="text-slate-300">{alt.reasonKo}</p>}
                      {alt.trait.descriptionKo && <p className="text-slate-500">{alt.trait.descriptionKo}</p>}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {trait.summaryKo && <p className="line-clamp-2 text-[12px] text-slate-400">{trait.summaryKo}</p>}
    </div>
  );
}

/* ---------------- main ---------------- */

export default function SkillTraitRecommender({
  character,
  skill,
  trait,
  onAlternativeCoreClick,
}: SkillTraitRecommenderProps) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <SkillCard character={character} skill={skill} />
      <TraitCard trait={trait} onAlternativeCoreClick={onAlternativeCoreClick} />
    </div>
  );
}
