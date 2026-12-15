"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, FlaskConical, GitBranch, History, RefreshCw, Sparkles } from "lucide-react";
import {
  evaluateBuild,
  getCharacterArchetypes,
  type ArchetypeDefinition,
  type BuildAnalysisResult,
  type CharacterData,
  type ItemData,
  type GradeFilter,
  type ItemSlot,
  type RankedItem,
  type StatKey,
  type WeaponType,
} from "@/engine";
import { usePatchData } from "@/lib/usePatchData";
import { BASE_PATH } from "@/lib/dataLoader";
import { DEFAULT_ASSET_BASE, SLOT_ORDER } from "@/lib/ui";
import CharacterPicker from "@/components/CharacterPicker";
import CharacterHero from "@/components/CharacterHero";
import ArchetypeControls from "@/components/ArchetypeControls";
import MythicUpgrades from "@/components/MythicUpgrades";
import RecommendedBuildPanel from "@/components/RecommendedBuildPanel";
import SkillTraitRecommender from "@/components/SkillTraitRecommender";
import TierListBoard from "@/components/TierListBoard";
import ItemDetailModal from "@/components/ItemDetailModal";
import PatchDiffDrawer from "@/components/PatchDiffDrawer";

const DEFAULT_CHARACTER_EN = "Estelle";
const DEFAULT_CHARACTER_KO = "에스텔";
const REPO_URL = "https://github.com/scars2ax/er-synergy-lab";

const GRADE_FILTERS: Record<GradeFilter, string> = {
  legend: "전설 코어 (기본)", includeMythic: "초월(혈템) 포함", mythic: "초월(혈템)만", all: "전체(영웅 포함)",
};
const BUILD_TITLES: Record<GradeFilter, string> = {
  legend: "추천 전설 코어 · 5부위", includeMythic: "전설 + 초월 추천 빌드 · 혈템 최대 1개",
  mythic: "초월 장비 비교 · 부위별 후보", all: "전체 등급 추천 빌드 · 혈템 최대 1개",
};

type Weights = Partial<Record<StatKey, number>>;

export default function Home() {
  const [version, setVersion] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const data = usePatchData(version, reloadKey);
  const bundle = data.bundle;
  const snapshot = bundle?.current ?? null;
  const previous = bundle?.previous ?? null;

  const [charCode, setCharCode] = useState<number | null>(null);
  const [weaponType, setWeaponType] = useState<WeaponType | null>(null);
  const [archetypeId, setArchetypeId] = useState<string | null>(null);
  const [customWeights, setCustomWeights] = useState<Weights | null>(null);
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>("legend");
  const [detail, setDetail] = useState<RankedItem | null>(null);
  const [diffOpen, setDiffOpen] = useState(false);
  const [focusSlot, setFocusSlot] = useState<ItemSlot | null>(null);

  // ---- resolve character (default: Estelle) ----
  const character: CharacterData | null = useMemo(() => {
    if (!snapshot || snapshot.characters.length === 0) return null;
    return (
      snapshot.characters.find((c) => c.code === charCode) ??
      snapshot.characters.find((c) => c.nameEn === DEFAULT_CHARACTER_EN || c.nameKo === DEFAULT_CHARACTER_KO) ??
      snapshot.characters[0]
    );
  }, [snapshot, charCode]);

  const archetypes: ArchetypeDefinition[] = useMemo(
    () => (character ? getCharacterArchetypes(character, weaponType ?? character.defaultWeapon) : []),
    [character, weaponType],
  );

  const archetype: ArchetypeDefinition | null = useMemo(() => {
    if (archetypes.length === 0) return null;
    return (
      archetypes.find((a) => a.id === archetypeId) ?? archetypes.find((a) => a.isMetaDefault) ?? archetypes[0]
    );
  }, [archetypes, archetypeId]);

  const activeWeapon: WeaponType | null = useMemo(() => {
    if (!character) return null;
    return weaponType && character.weaponTypes.includes(weaponType) ? weaponType : character.defaultWeapon;
  }, [character, weaponType]);

  // ---- run engine (client-side, instant) ----
  const analysis = useMemo((): { result: BuildAnalysisResult | null; error: string | null } => {
    if (!snapshot || !character || !archetype || !activeWeapon) return { result: null, error: null };
    try {
      const result = evaluateBuild({
        snapshot,
        previousSnapshot: previous,
        character,
        weaponType: activeWeapon,
        archetype,
        customWeights: customWeights ?? undefined,
        gradeFilter,
      });
      return { result, error: null };
    } catch (e) {
      return { result: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [snapshot, previous, character, archetype, activeWeapon, customWeights, gradeFilter]);
  const result = analysis.result;

  const recommendedCodes = useMemo(() => {
    if (!result) return [];
    return SLOT_ORDER.map((s) => result.recommendedLoadout[s]?.item.code).filter((c): c is number => c != null);
  }, [result]);

  const previousItemForDetail: ItemData | null = useMemo(() => {
    if (!detail || !previous) return null;
    return previous.items.find((i) => i.code === detail.item.code) ?? null;
  }, [detail, previous]);

  // ---- handlers ----
  const selectCharacter = useCallback((code: number) => {
    setCharCode(code);
    setWeaponType(null);
    setArchetypeId(null);
    setCustomWeights(null);
    setFocusSlot(null);
  }, []);

  const selectArchetype = useCallback((id: string) => {
    setArchetypeId(id);
    setCustomWeights(null);
  }, []);

  const openItem = useCallback((r: RankedItem) => {
    setDetail(r);
  }, []);

  const openBuildSlot = useCallback((r: RankedItem) => {
    setFocusSlot(r.item.slot);
    setDetail(r);
  }, []);

  const openItemData = useCallback(
    (item: ItemData) => {
      // Patch notes can reference equipment outside the selected tier filter.
      if (!snapshot || !character || !archetype || !activeWeapon) return;
      const ranked = result?.allRankedItems.find(r => r.item.code === item.code) ??
        evaluateBuild({ snapshot, previousSnapshot: previous, character, weaponType: activeWeapon,
          archetype, customWeights: customWeights ?? undefined, gradeFilter: [item.grade] })
          .allRankedItems.find(r => r.item.code === item.code);
      if (ranked) {
        setDiffOpen(false);
        setDetail(ranked);
      }
    },
    [result, snapshot, previous, character, activeWeapon, archetype, customWeights],
  );

  // Keep the item modal in sync with recalculated scores.
  useEffect(() => {
    if (!detail || !result) return;
    const fresh = result.allRankedItems.find(r => r.item.code === detail.item.code) ??
      result.mythicUpgrades.find(u => u.upgrade.item.code === detail.item.code)?.upgrade;
    setDetail(fresh ?? null);
  }, [result]); // eslint-disable-line react-hooks/exhaustive-deps

  const assetBaseUrl = snapshot?.assetBaseUrl || DEFAULT_ASSET_BASE;
  const patchVersion = snapshot?.patchVersion ?? "";

  // ---- render ----
  return (
    <div className="min-h-screen">
      <Navbar
        versions={bundle?.index.patches.map((p) => p.version) ?? []}
        selected={patchVersion}
        previousVersion={previous?.patchVersion}
        onVersionChange={(v) => {
          setVersion(v);
          setDetail(null);
        }}
        onOpenDiff={() => setDiffOpen(true)}
        loading={data.status === "loading"}
        diffCount={snapshot?.patchNotes.length ?? 0}
      />

      <main className="mx-auto max-w-[1440px] px-3 pb-16 pt-4 sm:px-5 lg:px-8">
        {data.status === "error" && !snapshot && (
          <ErrorState message={data.error} onRetry={() => setReloadKey((k) => k + 1)} />
        )}

        {!snapshot && data.status !== "error" && <LoadingSkeleton />}

        {snapshot && character && activeWeapon && (
          <div className="flex flex-col gap-4 fade-in">
            {data.status === "error" && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-200">
                <AlertTriangle className="h-4 w-4" /> {data.error}
              </div>
            )}

            <section>
              <CharacterPicker
                characters={snapshot.characters}
                selectedCode={character.code}
                onSelect={selectCharacter}
                assetBaseUrl={assetBaseUrl}
              />
            </section>

            <CharacterHero
              character={character}
              weaponType={activeWeapon}
              onWeaponChange={(w) => {
                if (w === activeWeapon) return;
                setWeaponType(w);
                setArchetypeId(null);
                setCustomWeights(null);
                setFocusSlot(null);
              }}
              assetBaseUrl={assetBaseUrl}
              patchVersion={patchVersion}
              archetype={archetype}
            />

            {archetype && (
              <section>
                <ArchetypeControls
                  archetypes={archetypes}
                  selectedId={archetype.id}
                  onSelect={selectArchetype}
                  effectiveWeights={result?.archetype.statWeights ?? archetype.statWeights}
                  customWeights={customWeights}
                  onCustomWeightsChange={setCustomWeights}
                />
              </section>
            )}

            {analysis.error && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                빌드 계산 중 오류가 발생했습니다: {analysis.error}
              </div>
            )}

            {result && (
              <>
                <div id="grade-filter" role="group" aria-label="추천 빌드 및 티어표 등급 필터"
                  className="flex scroll-mt-20 flex-wrap items-center gap-2">
                  <span className="mr-1 text-xs font-bold text-slate-300">빌드 · 티어표 등급</span>
                  {(Object.keys(GRADE_FILTERS) as GradeFilter[]).map(key => (
                    <button type="button" key={key} aria-pressed={gradeFilter === key}
                      onClick={() => setGradeFilter(key)}
                      className={`rounded-full border px-3 py-2 text-xs font-bold transition ${gradeFilter === key
                        ? "border-sky-300 bg-sky-400 text-slate-950"
                        : "border-[#314061] bg-[#101726] text-slate-300 hover:border-sky-400"}`}>
                      {GRADE_FILTERS[key]}
                    </button>
                  ))}
                </div>
                <RecommendedBuildPanel result={result} title={BUILD_TITLES[gradeFilter]} onItemClick={openBuildSlot} />
                <MythicUpgrades upgrades={result.mythicUpgrades} onItemClick={openItem} />

                <section>
                  <SkillTraitRecommender
                    character={character}
                    skill={result.skillRecommendation}
                    trait={result.traitRecommendation}
                  />
                </section>

                <section id="tier-list">
                  <TierListBoard
                    tierListBySlot={result.tierListBySlot}
                    allRankedItems={result.allRankedItems}
                    gradeLabel={GRADE_FILTERS[gradeFilter]}
                    onItemClick={openItem}
                    recommendedCodes={recommendedCodes}
                    focusSlot={focusSlot}
                  />
                </section>
              </>
            )}

            <Footer snapshot={snapshot} />
          </div>
        )}

        {snapshot && !character && (
          <div className="hud-panel p-8 text-center text-slate-400">이 패치 데이터에 실험체가 없습니다.</div>
        )}
      </main>

      <ItemDetailModal
        ranked={detail}
        previousItem={previousItemForDetail}
        patchNotes={snapshot?.patchNotes ?? []}
        onClose={() => setDetail(null)}
      />

      {snapshot && bundle && (
        <PatchDiffDrawer
          open={diffOpen}
          onClose={() => setDiffOpen(false)}
          current={snapshot}
          previous={previous}
          movers={result?.topPatchMovers ?? []}
          index={bundle.index}
          selectedVersion={patchVersion}
          onVersionChange={(v) => setVersion(v)}
          onItemClick={openItemData}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Navbar({
  versions,
  selected,
  previousVersion,
  onVersionChange,
  onOpenDiff,
  loading,
  diffCount,
}: {
  versions: string[];
  selected: string;
  previousVersion?: string;
  onVersionChange: (v: string) => void;
  onOpenDiff: () => void;
  loading: boolean;
  diffCount: number;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#24304a] bg-[#090d16]/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-3 px-3 sm:px-5 lg:px-8">
        <a href={`${BASE_PATH}/`} className="flex items-center gap-2.5">
          <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-violet-500 shadow-[0_0_16px_rgba(56,189,248,.45)]">
            <FlaskConical className="h-4.5 w-4.5 text-[#05101d]" strokeWidth={2.6} />
          </span>
          <span className="leading-tight">
            <span className="block text-[15px] font-black tracking-tight text-white">
              ER Synergy <span className="text-sky-400">Lab</span>
            </span>
            <span className="hidden text-[10px] font-medium text-slate-400 sm:block">이터널 리턴 시너지 빌드 연구소</span>
          </span>
        </a>

        <div className="ml-auto flex items-center gap-2">
          {loading && <RefreshCw className="h-4 w-4 animate-spin text-sky-400" aria-label="불러오는 중" />}

          <label className="flex items-center gap-1.5 rounded-lg border border-[#24304a] bg-[#101726] px-2 py-1.5 text-xs">
            <span className="hidden text-slate-400 sm:inline">패치</span>
            <select
              value={selected}
              onChange={(e) => onVersionChange(e.target.value)}
              className="bg-transparent font-bold text-white outline-none [&>option]:bg-[#101726]"
              aria-label="패치 버전 선택"
            >
              {versions.length === 0 && <option value="">—</option>}
              {versions.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
            {previousVersion && <span className="hidden text-slate-500 md:inline">vs {previousVersion}</span>}
          </label>

          <button
            type="button"
            onClick={onOpenDiff}
            className="relative flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-300 transition hover:bg-sky-500/20 hover:shadow-[0_0_14px_rgba(56,189,248,.35)]"
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">패치노트 변동</span>
            <span className="sm:hidden">패치</span>
            {diffCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 rounded-full bg-rose-500 px-1.5 text-[9px] font-black text-white">
                {diffCount}
              </span>
            )}
          </button>

          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden items-center gap-1.5 rounded-lg border border-[#24304a] bg-[#101726] px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 transition hover:text-white lg:flex"
            title="GitHub Pages로 배포되는 정적 사이트"
          >
            <GitBranch className="h-3.5 w-3.5" /> GitHub Pages
          </a>
        </div>
      </div>
    </header>
  );
}

function LoadingSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="데이터 불러오는 중">
      <div className="hud-panel flex gap-3 overflow-hidden p-3">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="h-16 w-14 shrink-0 rounded-xl shimmer" />
        ))}
      </div>
      <div className="h-[240px] rounded-2xl shimmer" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl shimmer" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-44 rounded-xl shimmer" />
        ))}
      </div>
      <p className="flex items-center justify-center gap-2 text-sm text-slate-400">
        <Sparkles className="h-4 w-4 text-sky-400" /> 루미아 섬 최신 패치 데이터를 불러오는 중…
      </p>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="hud-panel mx-auto mt-10 max-w-lg p-8 text-center">
      <AlertTriangle className="mx-auto h-10 w-10 text-amber-400" />
      <h2 className="mt-3 text-lg font-black text-white">패치 데이터를 불러오지 못했어요</h2>
      <p className="mt-1 break-all text-sm text-slate-400">{message}</p>
      <p className="mt-2 text-xs text-slate-500">
        <code>public/data/patches.json</code> 이 생성되었는지 확인해 주세요 (pipeline 실행).
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-bold text-[#05101d] hover:bg-sky-400"
      >
        <RefreshCw className="h-4 w-4" /> 다시 시도
      </button>
    </div>
  );
}

function Footer({ snapshot }: { snapshot: { patchVersion: string; releaseDate: string; sourceTitle: string; sourceUrl: string; generatedAt: string; dataSource: string } }) {
  return (
    <footer className="mt-4 flex flex-col items-center gap-1 border-t border-[#24304a] pt-5 text-center text-[11px] text-slate-500">
      <p>
        데이터 기준:{" "}
        <a href={snapshot.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline">
          {snapshot.sourceTitle}
        </a>{" "}
        · 출시 {snapshot.releaseDate} · 생성 {snapshot.generatedAt.slice(0, 10)} ·{" "}
        {snapshot.dataSource === "official_api" ? "공식 API" : "DAK.GG 장비 데이터 · 패치노트 기반"}
      </p>
      <p>
        게임 이미지 © Nimble Neuron · Eternal Return. 이 사이트는 비공식 팬 연구 도구이며 점수는 시뮬레이션 추정치입니다.
      </p>
    </footer>
  );
}
