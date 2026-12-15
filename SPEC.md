# ER Synergy Lab — Architecture & Data Contract (`SPEC.md`)

## 1. Overview
**ER Synergy Lab** is an Eternal Return (이터널 리턴) theorycraft & off-meta build tier list web app deployed statically to **GitHub Pages**, powered by a **weekly Python patch-sync pipeline** (official ER Open API + official patch notes crawler/parser + verified official image CDN).

Example core user flow:
- User picks **에스텔 (Estelle)** (or any character).
- User switches from her standard `체력+스증 탱/브루저` archetype to an experimental archetype like **`풀스증 누킹`** or **`공속스증 지속딜`** (or adjusts custom stat weight sliders).
- Instantly (<10ms client-side), the app computes and displays with **official game icons & artwork**:
  1. **Recommended 5-Slot Build** (Weapon, Chest, Head, Arm, Leg) with grade borders & synergy badges.
  2. **Optimal Skill Master Order** (Q/W/E/R icons + per-skill scaling breakdown under the selected archetype).
  3. **Best Core & Sub Augments / Traits** (주특성 핵심 + 보조 2개, 부특성 보조 2개 with official icons & group colors).
  4. **Slot-by-Slot Item Tier List (S / A / B / C / D)** with score breakdowns, passive synergy tags, and **patch-over-patch tier deltas** (`13.3` vs `13.2`).

---

## 2. Directory Layout
```
er-synergy-lab/
├── SPEC.md
├── README.md
├── .github/workflows/
│   ├── weekly-patch-sync.yml     # Weekly cron (Thu KST) -> run Python pipeline -> commit data
│   └── deploy-pages.yml          # Build Next.js static export -> deploy to GitHub Pages
├── pipeline/                     # Owned by Agent 1 (Python)
│   ├── requirements.txt
│   ├── .env.example
│   ├── er_api.py                 # open-api.bser.io v2/data + v1/l10n client
│   ├── patch_crawler.py          # playeternalreturn.com/api/v1/posts/news + HTML diff parser
│   ├── asset_resolver.py         # Verifies/maps official CDN asset URLs + fallbacks
│   ├── seed_data.py              # Verified ER 13.3 & 13.2 seed dataset (8 chars, 55+ items, traits)
│   ├── sync_patch.py             # CLI entrypoint: builds web/public/data/*.json
│   └── tests/test_pipeline.py    # pytest suite
└── web/                          # Next.js 15 App Router (Static Export for GitHub Pages)
    ├── package.json
    ├── next.config.ts            # output: 'export', images: { unoptimized: true }, basePath env
    ├── tsconfig.json
    ├── vitest.config.ts
    ├── public/data/
    │   ├── patches.json          # Index of available patches (["13.3", "13.2"])
    │   ├── patch-13.3.json       # Full PatchSnapshot JSON (current)
    │   ├── patch-13.2.json       # Previous PatchSnapshot JSON (for tier delta diffing)
    │   └── latest.json           # Copy of current PatchSnapshot JSON
    └── src/
        ├── engine/               # Owned by Agent 2 (TypeScript pure hybrid scoring engine)
        │   ├── types.ts
        │   ├── archetypes.ts
        │   ├── scoring.ts
        │   ├── recommender.ts
        │   ├── diff.ts
        │   ├── index.ts
        │   └── __tests__/scoring.test.ts
        ├── app/                  # Owned by Agent 3 (Next.js pages & styles)
        │   ├── layout.tsx
        │   ├── page.tsx
        │   └── globals.css
        └── components/           # Owned by Agent 3 (Visual-first game UI)
            ├── GameImage.tsx
            ├── CharacterPicker.tsx
            ├── CharacterHero.tsx
            ├── ArchetypeControls.tsx
            ├── RecommendedBuildPanel.tsx
            ├── SkillTraitRecommender.tsx
            ├── TierListBoard.tsx
            ├── ItemDetailModal.tsx
            └── PatchDiffDrawer.tsx
```

---

## 3. Verified Official Asset URL Contract
All images use `assetBaseUrl` from `PatchSnapshot` (default: `https://cdn.dak.gg/assets/er/game-assets/13.3.0`).
Every asset URL verified HTTP 200:
- Character Lobby (Hero): `{assetBaseUrl}/CharLobby_{englishName}_S000.png`
- Character Profile (Card): `{assetBaseUrl}/CharProfile_{englishName}_S000.png`
- Character Community (Square Portrait): `{assetBaseUrl}/CharCommunity_{englishName}_S000.png`
- Item Icon: `{assetBaseUrl}/ItemIcon_{itemCode}.png`
- Skill Icon: `{assetBaseUrl}/SkillIcon_{skillIconCode}.png` (e.g. Estelle: `1056100` P, `1056200` Q, `1056300` W, `1056400` E, `1056500` R)
- Trait Icon: `{assetBaseUrl}/TraitSkillIcon_{traitIconCode}.png` (e.g. `7000200`)
- Weapon Type Icon: `{assetBaseUrl}/Ico_Ability_{weaponType}.png` (e.g. `Axe`, `Pistol`, `Glove`, `AssaultRifle`, `Bat`, `TwoHandSword`, `Arcana`, `Whip`, `Dagger`)

Every `GameImage` component MUST support an `onError` fallback rendering a crisp styled emblem/icon so no broken image ever appears.

---

## 4. Shared JSON Data Schema (`PatchSnapshot`)
Both Python (`pipeline/`) and TypeScript (`web/src/engine/types.ts`) MUST conform to this exact schema:

```ts
export type ItemSlot = "Weapon" | "Chest" | "Head" | "Arm" | "Leg";
export type ItemGrade = "Epic" | "Legend" | "Mythic";
export type WeaponType =
  | "Axe"
  | "Pistol"
  | "Glove"
  | "AssaultRifle"
  | "Bat"
  | "TwoHandSword"
  | "Arcana"
  | "Whip"
  | "Dagger"
  | "SniperRifle";

export type TraitGroup = "Havoc" | "Chaos" | "Fortification" | "Support";
export type SkillKey = "P" | "Q" | "W" | "E" | "R";

export type StatKey =
  | "attackPower"
  | "skillAmp"
  | "skillAmpRatio"       // % skill amp (e.g. 0.08 = 8%)
  | "attackSpeedRatio"    // e.g. 0.35 = 35%
  | "criticalStrikeChance"// e.g. 0.25 = 25%
  | "maxHp"
  | "defense"
  | "cooldownReduction"   // e.g. 0.15 = 15%
  | "penetrationDefense"       // flat armor/skill pen
  | "penetrationDefenseRatio"  // % armor/skill pen
  | "moveSpeed"
  | "lifeSteal"           // omnivamp / lifesteal
  | "hpRegenRatio"
  | "tenacity"            // crowd control reduction
  | "attackRange";

export type PassiveTag =
  | "intent"          // 의념 (스킬 후 강화 평타)
  | "corruption"      // 부패 (스킬 피해 시 최대체력 비례 지속피해)
  | "curse"           // 저주 (스킬 적중 시 추가 고정/스킬 피해)
  | "swift_strides"   // 신속 (평타/스킬 적중 시 이속)
  | "fervor"          // 열정 (기본 공격 시 공속/추가피해 중첩)
  | "healing_reduction" // 치유 감소 (치감)
  | "thorns"          // 가시 / 반사
  | "radiance"        // 광휘 / 불꽃결계 (근접 지속 피해)
  | "smite"           // 선고 / 처형
  | "cooldown_cap"    // 쿨감 최대치 증가
  | "shield_boost"    // 보호막/회복 증가
  | "cc_enhance"      // 둔화/CC 시너지 (한파 등)
  | "on_hit"          // 기본 공격 추가 스킬 피해 (온힛)
  | "burst_amp"       // 순간 폭딜 증폭
  | "sustain_drain";  // 전투 지속력/흡혈

export interface ItemPassive {
  id: string;
  nameKo: string;
  descriptionKo: string;
  tags: PassiveTag[];
  uniqueGroup?: string; // Non-stackable unique passive group ID (e.g. "intent", "healing_reduction")
  powerValue: number;   // 1..10 normalized intrinsic passive strength
}

export interface ItemData {
  code: number;
  nameKo: string;
  nameEn: string;
  slot: ItemSlot;
  weaponType?: WeaponType; // Required when slot === "Weapon"
  grade: ItemGrade;
  iconUrl: string;
  stats: Partial<Record<StatKey, number>>;
  passives: ItemPassive[];
  patchChange?: "buff" | "nerf" | "adjust" | "new" | null;
  patchSummaryKo?: string;
}

export interface SkillScaling {
  key: SkillKey;
  nameKo: string;
  iconUrl: string;
  descriptionKo: string;
  baseDamage: number[];         // per rank (len 5 for Q/W/E, len 3 for R, len 3 for P)
  skillAmpCoeff: number;        // e.g. 0.85 = 85% skill amp
  attackPowerCoeff: number;     // e.g. 0.40 = 40% attack power
  maxHpCoeff: number;           // e.g. 0.08 = 8% max HP
  attackSpeedSynergy: number;   // 0..1 how strongly attack speed amplifies this skill / passive
  cooldown: number[];           // base cooldown per rank
  hasCc: boolean;
  hasShieldOrHeal: boolean;
  isAutoAttackResetOrBuff: boolean;
  hitCount: number;             // multi-hit / tick count in a standard rotation
  tags: string[];               // e.g. ["burst", "sustained", "on_hit", "cc", "tank", "utility"]
}

export interface CharacterPresetOverride {
  archetypeId: string;
  labelKo: string;
  taglineKo: string;
  isMetaDefault?: boolean;
  statWeightOverrides?: Partial<Record<StatKey, number>>;
  passiveTagBoosts?: Partial<Record<PassiveTag, number>>;
}

export interface CharacterData {
  code: number;
  nameKo: string;
  nameEn: string;
  roleKo: string;               // e.g. "탱커 / 브루저"
  weaponTypes: WeaponType[];
  defaultWeapon: WeaponType;
  rangeType: "melee" | "ranged";
  portraitUrl: string;          // CharCommunity
  profileUrl: string;           // CharProfile
  lobbyUrl: string;             // CharLobby
  baseStats: {
    maxHp: number;
    hpPerLevel: number;
    attackPower: number;
    attackPowerPerLevel: number;
    defense: number;
    defensePerLevel: number;
    attackSpeed: number;
    moveSpeed: number;
  };
  combatProfile: {
    baseAaWeight: number;       // 0..1 natural AA reliance
    baseSkillWeight: number;    // 0..1 natural skill reliance
    baseTankWeight: number;     // 0..1 natural durability reliance
    mobilityScore: number;      // 0..1
  };
  skills: SkillScaling[];       // P, Q, W, E, R
  recommendedArchetypes: CharacterPresetOverride[];
  patchChange?: "buff" | "nerf" | "adjust" | null;
  patchSummaryKo?: string;
}

export interface TraitData {
  code: number;
  iconCode: number;
  nameKo: string;
  group: TraitGroup;
  groupKo: string;              // 파괴 | 카오스 | 저항 | 지원
  tier: "Core" | "Sub1" | "Sub2"; // Core = 핵심, Sub1 = 상단 보조, Sub2 = 하단 보조
  iconUrl: string;
  descriptionKo: string;
  statAffinities: Partial<Record<StatKey, number>>; // 0..1
  passiveSynergies: PassiveTag[];
  playstyleTags: string[];      // ["burst", "sustained", "as_amp", "full_amp", "bruiser", "tank", "crit", "cdr", "melee", "ranged"]
  patchChange?: "buff" | "nerf" | "adjust" | null;
}

export interface PatchNoteEntry {
  category: "character" | "weapon" | "armor" | "trait" | "system";
  targetNameKo: string;
  targetCode?: number;
  changeType: "buff" | "nerf" | "adjust" | "new";
  details: string[];
}

export interface PatchSnapshot {
  patchVersion: string;         // e.g. "13.3"
  previousPatchVersion?: string;// e.g. "13.2"
  releaseDate: string;          // e.g. "2026-12-10"
  sourceTitle: string;          // e.g. "13.3 패치노트 - 2026년 12월 10일"
  sourceUrl: string;
  generatedAt: string;
  assetBaseUrl: string;
  dataSource: "official_api" | "hybrid_seed";
  characters: CharacterData[];
  items: ItemData[];
  traits: TraitData[];
  patchNotes: PatchNoteEntry[];
}

export interface PatchIndex {
  latest: string;
  patches: {
    version: string;
    releaseDate: string;
    sourceTitle: string;
    file: string; // e.g. "patch-13.3.json"
  }[];
}
```

---

## 5. Engine Public API (`web/src/engine/index.ts`)
Agent 2 MUST export these exact functions and types for Agent 3 (UI):
- `ARCHETYPE_PRESETS: ArchetypeDefinition[]`
- `getCharacterArchetypes(character: CharacterData): ArchetypeDefinition[]`
- `evaluateBuild(params: { snapshot: PatchSnapshot; previousSnapshot?: PatchSnapshot | null; character: CharacterData; weaponType: WeaponType; archetype: ArchetypeDefinition; customWeights?: Partial<Record<StatKey, number>>; gradeFilter?: ItemGrade[]; }): BuildAnalysisResult`

Where `BuildAnalysisResult` contains:
- `archetype`: resolved `ArchetypeDefinition` & effective normalized `statWeights`
- `recommendedLoadout`: `Record<ItemSlot, RankedItem | null>` + `totalStats` + `activePassives` + `expectedComboDamage` + `expectedSustainedDps` + `effectiveHp`
- `tierListBySlot`: `Record<ItemSlot, RankedItem[]>` & `allRankedItems: RankedItem[]` (each `RankedItem` has `item`, `score` 0-100, `tier`: `"S"|"A"|"B"|"C"|"D"`, `breakdown`: `{ statScore, skillSimScore, passiveSynergyScore }`, `reasonsKo: string[]`, `patchDelta?: { scoreDiff: number; rankDiff: number; prevTier?: TierRank; isNew?: boolean }`)
- `skillRecommendation`: `{ masterOrder: SkillKey[]; fullOrder18: SkillKey[]; skillBreakdowns: { key: SkillKey; nameKo: string; iconUrl: string; contributionPct: number; reasonKo: string }[]; summaryKo: string }`
- `traitRecommendation`: `{ primaryGroup: TraitGroup; secondaryGroup: TraitGroup; core: RankedTrait; primarySubs: RankedTrait[]; secondarySubs: RankedTrait[]; alternativeCores: RankedTrait[]; summaryKo: string }`
- `topPatchMovers`: `{ item: ItemData; prevTier: TierRank; currTier: TierRank; scoreDiff: number; reasonKo: string }[]`
