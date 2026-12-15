"use client";

import { Footprints, Gauge, Heart, Shield, Sparkles, Swords } from "lucide-react";
import type { ArchetypeDefinition, CharacterData, WeaponType } from "@/engine";
import GameImage from "@/components/GameImage";
import { PATCH_CHANGE_META, WEAPON_LABEL_KO, cx, weaponIconUrl } from "@/lib/ui";

export interface CharacterHeroProps {
  character: CharacterData;
  weaponType: WeaponType;
  onWeaponChange: (w: WeaponType) => void;
  assetBaseUrl: string;
  patchVersion: string;
  archetype?: ArchetypeDefinition | null;
}

function fmt(n: number, digits = 0): string {
  if (!Number.isFinite(n)) return "-";
  return Number(n.toFixed(digits)).toString();
}

export default function CharacterHero({
  character,
  weaponType,
  onWeaponChange,
  assetBaseUrl,
  patchVersion,
  archetype,
}: CharacterHeroProps) {
  const bs = character.baseStats;
  const mastery = character.weaponProfiles?.[weaponType];
  const stats = [
    { label: "체력", value: fmt(bs.maxHp), Icon: Heart, color: "#34d399" },
    { label: "공격력", value: fmt(bs.attackPower), Icon: Swords, color: "#fb7185" },
    { label: "방어력", value: fmt(bs.defense), Icon: Shield, color: "#60a5fa" },
    { label: "공속", value: fmt(bs.attackSpeed + (character.weaponAttackSpeed?.[weaponType] ?? 0), 3), Icon: Gauge, color: "#fbbf24" },
    { label: "이속", value: fmt(bs.moveSpeed, 2), Icon: Footprints, color: "#38bdf8" },
  ];
  const patch = character.patchChange ? PATCH_CHANGE_META[character.patchChange] : null;
  const isMelee = character.rangeType === "melee";

  return (
    <section
      className="hud-panel relative isolate overflow-hidden"
      style={{ background: "linear-gradient(115deg, #090d16 0%, #101726 45%, #172033 100%)" }}
    >
      {/* Lobby art, right side, faded into the backdrop */}
      <div
        className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-[78%] sm:w-[62%] lg:w-[55%]"
        style={{
          maskImage: "linear-gradient(90deg, transparent 0%, rgba(0,0,0,.55) 22%, #000 55%)",
          WebkitMaskImage: "linear-gradient(90deg, transparent 0%, rgba(0,0,0,.55) 22%, #000 55%)",
        }}
      >
        <GameImage
          key={character.code}
          src={character.lobbyUrl}
          alt={character.nameKo}
          fallbackText={character.nameKo}
          fit="cover"
          position="center top"
          rounded="rounded-none"
          className="h-full w-full opacity-70 sm:opacity-90"
        />
      </div>
      {/* Bottom + left shading for text legibility */}
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "linear-gradient(0deg, rgba(9,13,22,.9) 0%, rgba(9,13,22,0) 45%), radial-gradient(120% 90% at 0% 50%, rgba(9,13,22,.85) 0%, rgba(9,13,22,0) 60%)",
        }}
      />
      {/* Cyan scanline accent */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-px"
        style={{ background: "linear-gradient(90deg, transparent, #38bdf8aa, transparent)" }}
      />

      <div className="flex min-h-[220px] flex-col justify-between gap-4 p-4 sm:min-h-[260px] sm:p-6">
        <div className="fade-in space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-md border border-[#24304a] bg-[#090d16]/70 px-2 py-0.5 text-[11px] font-bold text-slate-300">
              {character.roleKo}
            </span>
            <span
              className="rounded-md px-2 py-0.5 text-[11px] font-bold"
              style={{
                color: isMelee ? "#fb923c" : "#a78bfa",
                background: isMelee ? "rgba(251,146,60,.12)" : "rgba(167,139,250,.12)",
                boxShadow: `inset 0 0 0 1px ${isMelee ? "rgba(251,146,60,.4)" : "rgba(167,139,250,.4)"}`,
              }}
            >
              {isMelee ? "근거리" : "원거리"}
            </span>
            {patch && (
              <span
                className="flex max-w-full items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold"
                style={{ color: patch.color, background: `${patch.color}1f`, boxShadow: `inset 0 0 0 1px ${patch.color}66` }}
                title={character.patchSummaryKo}
              >
                <span>{patch.icon}</span>
                <span className="whitespace-nowrap">
                  {patchVersion} {patch.label}
                </span>
                {character.patchSummaryKo && (
                  <span className="hidden truncate font-medium text-slate-300 sm:inline sm:max-w-[260px]">
                    · {character.patchSummaryKo}
                  </span>
                )}
              </span>
            )}
          </div>

          <div>
            <h1
              className="text-3xl font-black tracking-tight text-white sm:text-5xl"
              style={{ textShadow: "0 2px 24px rgba(56,189,248,.25)" }}
            >
              {character.nameKo}
            </h1>
            <div className="mt-0.5 text-xs font-semibold uppercase tracking-[0.25em] text-slate-500 sm:text-sm">
              {character.nameEn}
            </div>
          </div>

          {archetype && (
            <div
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
              style={{
                color: archetype.badgeColor,
                background: `${archetype.badgeColor}1a`,
                boxShadow: `inset 0 0 0 1px ${archetype.badgeColor}66, 0 0 14px ${archetype.badgeColor}33`,
              }}
            >
              <Sparkles className="h-3 w-3" />
              현재 플레이스타일: {archetype.nameKo}
            </div>
          )}
        </div>

        <div className="space-y-3">
          {/* Weapon switcher */}
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="무기 선택">
            {character.weaponTypes.map((w) => {
              const active = w === weaponType;
              return (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onWeaponChange(w)}
                  className={cx(
                    "flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-xs font-bold backdrop-blur-sm transition-all",
                    active
                      ? "border-[#38bdf8] bg-[#38bdf8]/20 text-[#38bdf8] shadow-[0_0_14px_rgba(56,189,248,.45)]"
                      : "border-[#24304a] bg-[#090d16]/70 text-slate-300 hover:border-[#38bdf8]/60 hover:text-white",
                  )}
                >
                  <span
                    className={cx(
                      "flex h-6 w-6 items-center justify-center rounded-full",
                      active ? "bg-[#38bdf8]/25" : "bg-[#172033]",
                    )}
                  >
                    <GameImage
                      src={weaponIconUrl(assetBaseUrl, w)}
                      alt={WEAPON_LABEL_KO[w]}
                      fallbackText={WEAPON_LABEL_KO[w]}
                      fit="contain"
                      rounded="rounded"
                      className="h-4 w-4"
                    />
                  </span>
                  {WEAPON_LABEL_KO[w]}
                </button>
              );
            })}
          </div>

          {mastery && (
            <p className="text-xs text-slate-300">
              무기 숙련도 레벨당 공속 +{fmt(mastery.attackSpeedRatio * 100, 1)}% ·{" "}
              {mastery.skillAmpRatio ? "스킬 증폭" : "기본 공격 증폭"} +{fmt((mastery.skillAmpRatio ?? mastery.basicAttackAmp ?? 0) * 100, 1)}%
              <span className="text-slate-400"> · 숙련도 18 기준 계산</span>
            </p>
          )}
          {/* Base stats */}
          <div className="flex flex-wrap gap-1.5">
            {stats.map(({ label, value, Icon, color }) => (
              <div
                key={label}
                className="flex items-center gap-1.5 rounded-lg border border-[#24304a] bg-[#090d16]/75 px-2 py-1 backdrop-blur-sm"
              >
                <Icon className="h-3.5 w-3.5" style={{ color }} />
                <span className="text-[10px] font-semibold text-slate-500">{label}</span>
                <span className="text-xs font-bold tabular-nums text-slate-100">{value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
