# ER Synergy Lab — Architecture & Data Contract (`SPEC.md`)

## 1. Overview
**ER Synergy Lab** is an Eternal Return (이터널 리턴) theorycraft & off-meta build tier list web app deployed statically to **GitHub Pages**, powered by a **weekly Python patch-sync pipeline** (official ER Open API + official patch notes crawler/parser + verified official image CDN).

Example core user flow:
- User picks **에스텔 (Estelle)** (or any character).
- User switches from her standard `체력+스증 브루저` archetype to an experimental archetype like **`풀스증 누킹`** or **`공속스증 지속딜`** (or adjusts custom stat weight sliders).
- On the client, the app computes and displays with **official game icons & artwork**:
  1. **Recommended 5-Legend Core** (Weapon, Chest, Head, Arm, Leg) with grade borders, synergy badges and separate late-game Mythic upgrades.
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
│   ├── seed_data.py              # 13.3 seed and 13.2 reconstruction (8 characters, 341 items)
│   ├── import_items.py           # Compare or regenerate raw items from version-checked DAK.GG tables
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
            ├── MythicUpgrades.tsx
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
- Skill Icon: `{assetBaseUrl}/SkillIcon_{skillIconCode}.png` (e.g. Estelle: `1055100` P, `1055200` Q, `1055300` W, `1055400` E, `1055500` R)
- Trait Icon: `{assetBaseUrl}/TraitSkillIcon_{traitIconCode}.png` (e.g. `7000200`)
- Weapon Type Icon: `{assetBaseUrl}/Ico_Ability_{weaponType}.png` (e.g. `Axe`, `Pistol`, `Glove`, `AssaultRifle`, `Bat`, `TwoHandSword`, `Arcana`, `Tonfa`, `OneHandSword`, `DualSword`, `SniperRifle`)

Every `GameImage` component MUST support an `onError` fallback rendering a crisp styled emblem/icon so no broken image ever appears.

---

## 4. Shared JSON Data Schema (`PatchSnapshot`)
Both Python (`pipeline/`) and TypeScript (`web/src/engine/types.ts`) MUST conform to this exact schema:

```ts
export type ItemSlot = "Weapon" | "Chest" | "Head" | "Arm" | "Leg";
export type ItemGrade = "Epic" | "Legend" | "Mythic";
export type GradeFilter = "legend" | "includeMythic" | "mythic" | "all";
export type WeaponType =
  | "OneHandSword"
  | "DualSword"
  | "Tonfa"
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
  | "adaptiveForce" // resolved once as 1 AD or 2 skill amp per point
  | "moveSpeedRatio"
  | "vision"
  | "basicLifeSteal"
  | "criticalDamage"
  | "healingRatio"
  | "ultimateCdr"
  | "tacticalCdr"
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
  requires?: "allyProtection" | "immobilize";
  corruption?: { base: number; amp: number; seconds: number };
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
  uniqueStats?: StatKey[];
  materialCodes?: number[]; // flattened crafting ingredients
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
  bonusAdOnly?: boolean;
  basicAttackCoeff?: number;
  basicAttackByWeapon?: Partial<Record<WeaponType, number>>;
  followUp?: { nameKo: string; base: number[]; bonusAd?: number; skillAmp?: number };
  stacksByRank?: number[];
  extraHitPerAttackSpeed?: number;
  maxHits?: number;
  fixedCooldown?: boolean;
  defenseBuff?: number[];
  defenseCoeff?: number;        // scales temporary defense, never damage
  defenseDuration?: number;
  skillAmpByRank?: number[];
  attackPowerByRank?: number[];
  targetMaxHpCoeff?: number;
  targetCurrentHpByRank?: number[];
  attackSpeedBuff?: number[];
  protection?: { base?: number[]; missingHp?: number; maxHpByRank?: number[]; attackPower?: number; skillAmp?: number; damageDealt?: number; ticks?: number };
  attackSpeedSynergy: number;   // 0..1 priority hint for AA weaving, never a damage coefficient
  cooldown: number[];           // base cooldown per rank
  ccType?: "none" | "soft" | "hard";
  defensiveCcOnly?: boolean;
  hasCc: boolean;               // legacy display flag, never implies immobilization
  hasShieldOrHeal: boolean;
  protectsAlly?: boolean;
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
  weaponAttackSpeed?: Partial<Record<WeaponType, number>>;
  weaponProfiles?: Partial<Record<WeaponType, {
    attackSpeedRatio: number;
    basicAttackAmp?: number;
    skillAmpRatio?: number;
    skillOrder: string;         // observed levels 1–15, T mapped to P
    defaultPreset?: ArchetypeId;
    corePickRates?: Record<number, number>;
  }>>;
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
- `getCharacterArchetypes(character: CharacterData, weapon?: WeaponType): ArchetypeDefinition[]`
- `evaluateBuild(params: { snapshot: PatchSnapshot; previousSnapshot?: PatchSnapshot | null; character: CharacterData; weaponType: WeaponType; archetype: ArchetypeDefinition; customWeights?: Partial<Record<StatKey, number>>; gradeFilter?: GradeFilter | ItemGrade[]; }): BuildAnalysisResult`

Where `BuildAnalysisResult` contains:
- `archetype`: resolved `ArchetypeDefinition` & effective normalized `statWeights`
- `recommendedLoadout`: `Record<ItemSlot, RankedItem | null>` + `totalStats` + `activePassives` + `expectedComboDamage` + `expectedSustainedDps` + `effectiveHp`
- `tierListBySlot`: `Record<ItemSlot, RankedItem[]>` & `allRankedItems: RankedItem[]` (each `RankedItem` has `item`, `score` 0-100, `tier`: `"S"|"A"|"B"|"C"|"D"`, `breakdown`: `{ statScore, skillSimScore, passiveSynergyScore }`, `reasonsKo: string[]`, `patchDelta?: { scoreDiff: number; rankDiff: number; prevTier?: TierRank; isNew?: boolean }`)
- `mythicUpgrades` contains one `{slot, legend, upgrade, scoreDiff}` per comparable slot.
- `skillRecommendation`: `{ masterOrder: SkillKey[]; fullOrder18: SkillKey[]; skillBreakdowns: { key: SkillKey; nameKo: string; iconUrl: string; contributionPct: number; reasonKo: string }[]; summaryKo: string }`
- `traitRecommendation`: `{ primaryGroup: TraitGroup; secondaryGroup: TraitGroup; core: RankedTrait; primarySubs: RankedTrait[]; secondarySubs: RankedTrait[]; alternativeCores: RankedTrait[]; summaryKo: string }`
- `topPatchMovers`: `{ item: ItemData; prevTier: TierRank; currTier: TierRank; scoreDiff: number; reasonKo: string }[]`


## 6. Patch 13.3 equipment audit

Run `python pipeline/import_items.py` to compare the seed with the [Korean item table](https://er.dakgg.io/api/v1/data/items?hl=ko) and English names while the upstream asset version is 13.3.0. The importer rejects a different version. Use `--write` to regenerate the item portion of `seed_raw.py`. Then run `python pipeline/sync_patch.py --mode seed --verify-assets`. Seed mode remains deterministic and requires no network unless verifying assets.

The 341 craftable items cover the 11 weapon classes of the [eight selected characters](https://er.dakgg.io/api/v1/data/characters?hl=ko) plus Chest, Head, Arm and Leg. Keep the source grade and check the Korean tooltip header. Require a crafting recipe and require VF Blood Sample (401401) anywhere in the flattened recipe for exactly the Mythic grade. The 162 Legend, 53 Mythic and 126 Epic records include both basic and upgraded blood weapons. The recipe check excludes four noncraftable records from the previous seed, including 702601. The craftable 이단심판관 (202526) is Legend and has 30 defense, 30 + 5 per level Skill Amp and 15 cooldown reduction. 진홍빛 낫-새벽 (105702) inherits blood through 105502. 탭루트 (204413) also uses blood.

Flat and per-level stats add at level 18. Ratio values use fractions. Distinguish movement percentages from flat movement, basic attack life steal from omnivamp, and ultimate or tactical cooldown reduction from general reduction. Duplicate unique stats only contribute the largest value. Preserve flat attack power when a second line grants adaptive force. For example, 105502 grants 50 fixed AD and 59 adaptive force. A skill build receives 50 AD plus 118 Skill Amp and an AD build receives 109 AD. Raw item stats retain `adaptiveForce`. Loadout totals, the simulation and ranking resolve it exactly once. Never assign it a passive value.

The [13.3 notes](https://playeternalreturn.com/posts/news/4006) supply the reverse deltas for 13.2. Both files share the 13.3 asset base. The earlier snapshot is a reconstruction using documented changes, including the three 징벌 items. It is not an independent historical API export.

## 7. Ranking and display

The default `legend` mode uses only Legend items for the core, tiers and patch movement. `includeMythic` adds Mythic to the pool. `all` also adds Epic. Mixed builds consider zero or one blood item, re-optimizing the remaining slots for duplicate effects and cooldown overflow. `mythic` is an explicit comparison of Mythic candidates only. Existing grade arrays remain supported. The upgrade panel always compares the best compatible Mythic against the optimized Legend item in the same slot. A signed difference is the difference between item scores, independent of the marginal change to the entire loadout. Nonpositive comparisons display 전설 유지.

Weapons with basic attack mastery and kits without amp scaling use AD equivalents for the three amp presets and AD adaptive force. On other weapons the four skill archetypes convert adaptive force to Skill Amp. Explicit crit and penetration AD comparisons convert to attack power. Other builds use the natural profile and stat priorities. Derive the profile from damage and protection coefficients. For a zero-AD skill kit on a skill build, the AD weight stays zero after overrides and sliders. AD-only gear is excluded from recommendations and capped below A even in a tiny pool. Hybrid HP and Skill Amp receive a joint bonus, with additional preference for self-HP scaling. The separate `pure_tank` preset emphasizes defense. The attack-speed preset rewards attack speed or on-hit effects together with Skill Amp. Item score components are heuristic and subject to synergy adjustments, mismatch penalties and saturation near 100.

## 8. Character sources and simulation limits

The [DAK.GG skill table](https://er.dakgg.io/api/v1/data/skills?hl=ko) supplies identities, descriptions, icons and opening cooldowns. Its descriptions omit most coefficients. Representative damage and protection formulas were checked against the Korean skill tables for [Estelle](https://namu.wiki/w/에스텔%28이터널%20리턴%29), [Aya](https://namu.wiki/w/아야%28이터널%20리턴%29), [Hyunwoo](https://namu.wiki/w/현우%28이터널%20리턴%29), [Haze](https://namu.wiki/w/헤이즈%28이터널%20리턴%29), [Luke](https://namu.wiki/w/루크%28이터널%20리턴%29), [Jackie](https://namu.wiki/w/재키%28이터널%20리턴%29), [Bianca](https://namu.wiki/w/비앙카%28이터널%20리턴%29) and [Vanya](https://namu.wiki/w/바냐%28이터널%20리턴%29). Weapon base speeds use the corresponding Korean equipment tables, e.g. [Axe](https://namu.wiki/w/이터널%20리턴/아이템/장비/도끼). Patch cross-checks include [10.3](https://playeternalreturn.com/posts/news/3374), [10.7](https://playeternalreturn.com/posts/news/3504), [11.2](https://playeternalreturn.com/posts/news/3572), [Estelle W and E](https://playeternalreturn.com/posts/news/3606), [Jackie Q in 12.1b](https://playeternalreturn.com/posts/news/3780), [Hyunwoo Q base damage and cooldown in 12.5](https://playeternalreturn.com/posts/news/3867), [12.7 bonus AD and shield changes](https://playeternalreturn.com/posts/news/3924) and [13.2](https://playeternalreturn.com/posts/news/3982).

| Character | Casts represented |
| --- | --- |
| Estelle | Passive healing, Q bonus, normal W with target HP, E dash, self R with shield. No skill AD. |
| Aya | Passive shield, Q basic shot and skill shot, 6–10 W rounds, non-damaging E, R. |
| Hyunwoo | Hybrid passive, bonus AD on Q/E/R, defensive W, E contact plus wall hit and fully charged R. |
| Haze | Passive proc, normal Q, W, eight E bullets and R swing. No skill AD. |
| Luke | Passive utility, Q projectile and dash, W and E damage, R mark and projectile. |
| Jackie | Bleed, both Q casts, empowered W, E and minimum R finisher. |
| Bianca | Passive hit, both Q hits, six W healing ticks, charged E, both R hits. No skill AD. |
| Vanya | Passive attack and one four-stack proc plus shield, returning Q, five W ticks, inner E, R plus wake damage. No skill AD. |

Combat compares character level 18 and weapon mastery 18 against a 3,000 HP, 105 defense target. Both sides start at half health for current and missing HP formulas. Per-level mastery is additive with the corresponding attack speed, basic damage or Skill Amp ratio. Character level and mastery progress independently in a match. The model uses an opening basic weave, an active Jackie R buff and minimum damage for missing-health finishers. A wall collision, successful follow-ups and a full Bianca W channel are conditional scenarios. Hit counts, rotations, triggers, recovery, defense uptime and control weights are comparative estimates. Displayed sustained DPS covers 15 seconds.

## 9. Weapon and trait audit

See [the 40-skill audit](SKILL_AUDIT_13.3.md) for formulas, sources, variants and assumptions. DAK.GG 13.3 ranked squad Diamond+ weapon profiles use the leading skill build's first 15 levels and up to two core pick rates of at least 20%. These observations are fixed 13.3 references even when comparing reconstructed item changes. R takes priority at 16, then the remaining basic is advanced at 17–18. The attack-speed experiment can prioritize an empowered basic instead. Switching weapons resets preset and stat overrides. Glove defaults to the AD and HP fighter. Tonfa exposes amp experiments. Aya uses an AA preset with Assault Rifle and amp with Pistol and Sniper Rifle.

Seeds always emit ccType. Hard means immobilization or displacement including conditional wall stuns, roots, fear and sleep. Soft includes slows and vision impairment. Legacy hasCc and the cc tag are derived and never authorize immobilization. Only non-defensive Q/W/E hard control enables 가시 덤불 and only melee kits with those triggers qualify for 금강. Ultimate-only control cannot substitute. Ranged kits exclude 불괴, 응징 and 와류. Select the core and its alternatives from eligible candidates first. Then evaluate 초재생 and 대담 using skill healing, protection or the actual selected 헌신, 치유 드론, 빛의 수호 or 흡혈마. The primary group takes one sub from each row. Secondary picks can share a row. Economy subs reflect kiosk or takedown tempo. Pick rates add a bounded default-only preference after eligibility.

성법의 grants 30 defense, 120 Skill Amp at level 18 and a unique 25% Skill Amp ratio. It grants no HP. The ratio competes with 페르소나 and 임세티. 이단심판관 instead adds 15% cooldown reduction and 차원 균열. HP+amp and pure caster sustain presets favor HP+amp gear and keep zero-amp alternatives below it. Inactive ally-only and immobilization passives confer no synergy.

Run the domain suite with ER_AUDIT=1 to print the full 14-weapon × 8-preset Markdown table.
