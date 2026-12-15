"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LayoutGrid, Search, X } from "lucide-react";
import type { CharacterData, WeaponType } from "@/engine";
import GameImage from "@/components/GameImage";
import { PATCH_CHANGE_META, WEAPON_LABEL_KO, cx, weaponIconUrl } from "@/lib/ui";

export interface CharacterPickerProps {
  characters: CharacterData[];
  selectedCode: number;
  onSelect: (code: number) => void;
  assetBaseUrl: string;
}

const WEAPON_ORDER: WeaponType[] = [
  "Glove",
  "Axe",
  "Bat",
  "TwoHandSword",
  "Dagger",
  "Whip",
  "Arcana",
  "Pistol",
  "AssaultRifle",
  "SniperRifle",
];

function PatchDot({ change }: { change: CharacterData["patchChange"] }) {
  if (!change) return null;
  const meta = PATCH_CHANGE_META[change];
  return (
    <span
      className="absolute -left-1 -top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-black leading-none"
      style={{ background: "#090d16", color: meta.color, boxShadow: `0 0 0 1px ${meta.color}, 0 0 8px ${meta.color}88` }}
      title={`패치 ${meta.label}`}
      aria-label={`패치 ${meta.label}`}
    >
      {meta.icon}
    </span>
  );
}

function PortraitTile({
  character,
  selected,
  onClick,
  assetBaseUrl,
  size = 56,
}: {
  character: CharacterData;
  selected: boolean;
  onClick: () => void;
  assetBaseUrl: string;
  size?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      title={`${character.nameKo} (${character.nameEn})`}
      className="group flex shrink-0 flex-col items-center gap-1 outline-none"
      style={{ width: size + 8 }}
    >
      <span className="relative" style={{ width: size, height: size }}>
        <PatchDot change={character.patchChange} />
        <GameImage
          src={character.portraitUrl}
          alt={character.nameKo}
          fallbackText={character.nameKo}
          rounded="rounded-xl"
          className={cx(
            "h-full w-full transition-all duration-200",
            selected
              ? "ring-2 ring-[#38bdf8] ring-offset-2 ring-offset-[#090d16] shadow-[0_0_18px_rgba(56,189,248,.55)]"
              : "ring-1 ring-[#24304a] opacity-80 group-hover:opacity-100 group-hover:ring-[#38bdf8]/60 group-focus-visible:ring-2 group-focus-visible:ring-[#38bdf8]",
          )}
        />
        <span className="absolute -bottom-1 -right-1 z-10 flex h-[22px] w-[22px] items-center justify-center rounded-md border border-[#24304a] bg-[#090d16]/95">
          <GameImage
            src={weaponIconUrl(assetBaseUrl, character.defaultWeapon)}
            alt={WEAPON_LABEL_KO[character.defaultWeapon]}
            fallbackText={WEAPON_LABEL_KO[character.defaultWeapon]}
            fit="contain"
            rounded="rounded"
            className="h-4 w-4"
          />
        </span>
      </span>
      <span
        className={cx(
          "w-full truncate text-center text-[11px] font-semibold leading-tight",
          selected ? "text-[#38bdf8]" : "text-slate-400 group-hover:text-slate-200",
        )}
      >
        {character.nameKo}
      </span>
    </button>
  );
}

export default function CharacterPicker({ characters, selectedCode, onSelect, assetBaseUrl }: CharacterPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [weaponFilter, setWeaponFilter] = useState<WeaponType | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const sorted = useMemo(
    () => [...characters].sort((a, b) => a.nameKo.localeCompare(b.nameKo, "ko")),
    [characters],
  );

  const availableWeapons = useMemo(() => {
    const set = new Set<WeaponType>();
    characters.forEach((c) => c.weaponTypes.forEach((w) => set.add(w)));
    return WEAPON_ORDER.filter((w) => set.has(w));
  }, [characters]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sorted.filter((c) => {
      if (weaponFilter && !c.weaponTypes.includes(weaponFilter)) return false;
      if (!q) return true;
      return c.nameKo.toLowerCase().includes(q) || c.nameEn.toLowerCase().includes(q);
    });
  }, [sorted, query, weaponFilter]);

  // Esc closes, lock body scroll, focus search.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => searchRef.current?.focus(), 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(t);
    };
  }, [open]);

  // Keep the selected portrait visible in the strip.
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const el = strip.querySelector<HTMLElement>(`[data-code="${selectedCode}"]`);
    if (!el) return;
    const left = el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2;
    strip.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [selectedCode]);

  const handleSelect = (code: number) => {
    onSelect(code);
    setOpen(false);
  };

  return (
    <div className="hud-panel flex items-stretch gap-2 px-2 py-2.5 sm:px-3">
      <div ref={stripRef} className="scrollbar-thin relative flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-1 pb-1 pt-1.5">
        {sorted.map((c) => (
          <div key={c.code} data-code={c.code}>
            <PortraitTile
              character={c}
              selected={c.code === selectedCode}
              onClick={() => onSelect(c.code)}
              assetBaseUrl={assetBaseUrl}
            />
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-[#24304a] bg-[#101726] px-3 text-[11px] font-bold text-slate-300 transition-colors hover:border-[#38bdf8]/70 hover:text-[#38bdf8]"
        aria-haspopup="dialog"
      >
        <LayoutGrid className="h-5 w-5" />
        <span className="whitespace-nowrap">전체 보기</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-6 fade-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="실험체 선택"
        >
          <div className="hud-panel pop-in flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-[#24304a] px-4 py-3">
              <div>
                <div className="hud-title">실험체 선택</div>
                <div className="hud-sub">
                  {filtered.length} / {characters.length}명
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-[#24304a] p-1.5 text-slate-400 hover:border-[#38bdf8]/60 hover:text-white"
                aria-label="닫기"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 border-b border-[#24304a] px-4 py-3">
              <label className="flex items-center gap-2 rounded-lg border border-[#24304a] bg-[#090d16] px-3 py-2 focus-within:border-[#38bdf8]/70">
                <Search className="h-4 w-4 shrink-0 text-slate-500" />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="이름 검색 (한글 / English)"
                  className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-600 outline-none"
                />
                {query && (
                  <button type="button" onClick={() => setQuery("")} className="text-slate-500 hover:text-slate-200" aria-label="검색어 지우기">
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </label>
              <div className="scrollbar-thin flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setWeaponFilter(null)}
                  className={cx(
                    "shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition-colors",
                    weaponFilter === null
                      ? "border-[#38bdf8] bg-[#38bdf8]/15 text-[#38bdf8]"
                      : "border-[#24304a] text-slate-400 hover:text-slate-200",
                  )}
                >
                  전체
                </button>
                {availableWeapons.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setWeaponFilter(weaponFilter === w ? null : w)}
                    className={cx(
                      "flex shrink-0 items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-3 text-xs font-bold transition-colors",
                      weaponFilter === w
                        ? "border-[#38bdf8] bg-[#38bdf8]/15 text-[#38bdf8]"
                        : "border-[#24304a] text-slate-400 hover:text-slate-200",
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
                    {WEAPON_LABEL_KO[w]}
                  </button>
                ))}
              </div>
            </div>

            <div className="scrollbar-thin flex-1 overflow-y-auto p-4">
              {filtered.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">검색 결과가 없습니다</div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-x-2 gap-y-3">
                  {filtered.map((c) => (
                    <div key={c.code} className="flex justify-center">
                      <PortraitTile
                        character={c}
                        selected={c.code === selectedCode}
                        onClick={() => handleSelect(c.code)}
                        assetBaseUrl={assetBaseUrl}
                        size={60}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
