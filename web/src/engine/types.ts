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

export type TierRank = "S" | "A" | "B" | "C" | "D";

export type ArchetypeId =
  | "pure_tank"
  | "hp_amp_bruiser"
  | "full_skill_amp"
  | "as_skill_amp"
  | "cdr_utility"
  | "crit_aa"
  | "pen_assassin"
  | "sustain_fighter"
  | "custom";

export interface ArchetypeDefinition {
  id: ArchetypeId;
  nameKo: string;
  shortLabelKo: string;
  taglineKo: string;
  badgeColor: string;
  combatStyle: "burst" | "sustained" | "bruiser" | "utility" | "aa_dps";
  fightDurationSec: number;
  aaPerRotation: number;
  skillRotations: number;
  statWeights: Partial<Record<StatKey, number>>;
  passiveTagWeights: Partial<Record<PassiveTag, number>>;
  preferredTraitTags: string[];
  isMetaDefault?: boolean;
}

export interface RankedItem {
  item: ItemData;
  score: number;
  tier: TierRank;
  rankInSlot: number;
  breakdown: {
    statScore: number;
    skillSimScore: number;
    passiveSynergyScore: number;
  };
  reasonsKo: string[];
  adaptiveLabelKo?: string;
  mismatch?: boolean;
  patchDelta?: { scoreDiff: number; rankDiff: number; prevTier?: TierRank; isNew?: boolean };
}

export interface SkillBreakdown {
  key: SkillKey;
  nameKo: string;
  iconUrl: string;
  contributionPct: number;
  reasonKo: string;
}

export interface SkillRecommendation {
  masterOrder: SkillKey[];
  fullOrder18: SkillKey[];
  skillBreakdowns: SkillBreakdown[];
  summaryKo: string;
}

export interface RankedTrait {
  trait: TraitData;
  score: number;
  reasonKo: string;
}

export interface TraitRecommendation {
  primaryGroup: TraitGroup;
  secondaryGroup: TraitGroup;
  core: RankedTrait;
  primarySubs: RankedTrait[];
  secondarySubs: RankedTrait[];
  alternativeCores: RankedTrait[];
  summaryKo: string;
}

export interface PatchMover {
  item: ItemData;
  prevTier: TierRank;
  currTier: TierRank;
  scoreDiff: number;
  reasonKo: string;
}

export interface BuildAnalysisResult {
  archetype: ArchetypeDefinition;
  mythicUpgrades: { slot: ItemSlot; legend: RankedItem; upgrade: RankedItem; scoreDiff: number }[];
  recommendedLoadout: Record<ItemSlot, RankedItem | null> & {
    totalStats: Partial<Record<StatKey, number>>;
    activePassives: ItemPassive[];
    expectedComboDamage: number;
    expectedSustainedDps: number;
    effectiveHp: number;
  };
  tierListBySlot: Record<ItemSlot, RankedItem[]>;
  allRankedItems: RankedItem[];
  skillRecommendation: SkillRecommendation;
  traitRecommendation: TraitRecommendation;
  topPatchMovers: PatchMover[];
}
