import type { ItemGrade, ItemSlot, StatKey, TraitGroup, WeaponType, SkillKey } from "@/engine";

export type TierRank = "S" | "A" | "B" | "C" | "D";

export const DEFAULT_ASSET_BASE = "https://cdn.dak.gg/assets/er/game-assets/13.3.0";

export const SLOT_ORDER: ItemSlot[] = ["Weapon", "Chest", "Head", "Arm", "Leg"];

export const SLOT_LABEL_KO: Record<ItemSlot, string> = {
  Weapon: "무기",
  Chest: "옷",
  Head: "머리",
  Arm: "팔",
  Leg: "다리",
};

/** lucide-react icon name hint per slot (components pick the actual icon). */
export const SLOT_EMOJI: Record<ItemSlot, string> = {
  Weapon: "⚔️",
  Chest: "🛡️",
  Head: "⛑️",
  Arm: "🦾",
  Leg: "👢",
};

export const GRADE_LABEL_KO: Record<ItemGrade, string> = {
  Mythic: "신화",
  Legend: "전설",
  Epic: "영웅",
};

export const GRADE_COLOR: Record<ItemGrade, string> = {
  Mythic: "#ef4444",
  Legend: "#f59e0b",
  Epic: "#a855f7",
};

/** CSS class names defined in globals.css */
export const GRADE_CLASS: Record<ItemGrade, string> = {
  Mythic: "grade-mythic",
  Legend: "grade-legend",
  Epic: "grade-epic",
};

export const TIER_ORDER: TierRank[] = ["S", "A", "B", "C", "D"];

export const TIER_STYLE: Record<TierRank, { gradient: string; text: string; glow: string; label: string }> = {
  S: { gradient: "linear-gradient(135deg,#fde047 0%,#f59e0b 45%,#f43f5e 100%)", text: "#1a0f00", glow: "rgba(245,158,11,.55)", label: "사기" },
  A: { gradient: "linear-gradient(135deg,#a855f7 0%,#6366f1 50%,#22d3ee 100%)", text: "#ffffff", glow: "rgba(168,85,247,.5)", label: "강력" },
  B: { gradient: "linear-gradient(135deg,#38bdf8 0%,#0ea5e9 100%)", text: "#04121f", glow: "rgba(56,189,248,.45)", label: "준수" },
  C: { gradient: "linear-gradient(135deg,#34d399 0%,#059669 100%)", text: "#03140d", glow: "rgba(52,211,153,.4)", label: "무난" },
  D: { gradient: "linear-gradient(135deg,#64748b 0%,#334155 100%)", text: "#e2e8f0", glow: "rgba(100,116,139,.35)", label: "비추" },
};

export const TRAIT_GROUP_KO: Record<TraitGroup, string> = {
  Havoc: "파괴",
  Chaos: "카오스",
  Fortification: "저항",
  Support: "지원",
};

export const TRAIT_GROUP_COLOR: Record<TraitGroup, string> = {
  Havoc: "#ef4444",
  Chaos: "#a855f7",
  Fortification: "#3b82f6",
  Support: "#10b981",
};

export const WEAPON_LABEL_KO: Record<WeaponType, string> = {
  Axe: "도끼",
  Pistol: "권총",
  Glove: "글러브",
  AssaultRifle: "돌격소총",
  Bat: "방망이",
  TwoHandSword: "양손검",
  Arcana: "아르카나",
  Whip: "채찍",
  Dagger: "단검",
  SniperRifle: "저격총",
};

export function weaponIconUrl(assetBaseUrl: string | undefined, w: WeaponType): string {
  return `${assetBaseUrl || DEFAULT_ASSET_BASE}/Ico_Ability_${w}.png`;
}

export const SKILL_KEY_COLOR: Record<SkillKey, string> = {
  P: "#94a3b8",
  Q: "#38bdf8",
  W: "#34d399",
  E: "#f59e0b",
  R: "#f43f5e",
};

export const STAT_LABEL_KO: Record<StatKey, string> = {
  attackPower: "공격력",
  skillAmp: "스킬 증폭",
  skillAmpRatio: "스킬 증폭 %",
  attackSpeedRatio: "공격 속도",
  criticalStrikeChance: "치명타 확률",
  maxHp: "최대 체력",
  defense: "방어력",
  cooldownReduction: "쿨다운 감소",
  penetrationDefense: "방어 관통",
  penetrationDefenseRatio: "방어 관통 %",
  moveSpeed: "이동 속도",
  lifeSteal: "모든 피해 흡혈",
  hpRegenRatio: "체력 재생",
  tenacity: "방해 효과 저항",
  attackRange: "사거리",
};

export const STAT_SHORT_KO: Record<StatKey, string> = {
  attackPower: "공격",
  skillAmp: "스증",
  skillAmpRatio: "스증%",
  attackSpeedRatio: "공속",
  criticalStrikeChance: "치명",
  maxHp: "체력",
  defense: "방어",
  cooldownReduction: "쿨감",
  penetrationDefense: "관통",
  penetrationDefenseRatio: "관통%",
  moveSpeed: "이속",
  lifeSteal: "흡혈",
  hpRegenRatio: "재생",
  tenacity: "강인",
  attackRange: "사거리",
};

const RATIO_STATS = new Set<StatKey>([
  "skillAmpRatio",
  "attackSpeedRatio",
  "criticalStrikeChance",
  "cooldownReduction",
  "penetrationDefenseRatio",
  "lifeSteal",
  "hpRegenRatio",
  "tenacity",
]);

export function isRatioStat(k: StatKey): boolean {
  return RATIO_STATS.has(k);
}

export function formatStat(k: StatKey, v: number): string {
  if (RATIO_STATS.has(k)) {
    const pct = Math.abs(v) <= 1.5 ? v * 100 : v;
    return `${pct >= 0 ? "+" : ""}${Number(pct.toFixed(1))}%`;
  }
  return `${v >= 0 ? "+" : ""}${Number(v.toFixed(2))}`;
}

export const PATCH_CHANGE_META: Record<"buff" | "nerf" | "adjust" | "new", { label: string; icon: string; color: string }> = {
  buff: { label: "버프", icon: "▲", color: "#22c55e" },
  nerf: { label: "너프", icon: "▼", color: "#ef4444" },
  adjust: { label: "조정", icon: "◆", color: "#f59e0b" },
  new: { label: "신규", icon: "✦", color: "#38bdf8" },
};

export const PASSIVE_TAG_KO: Record<string, string> = {
  intent: "의념",
  corruption: "부패",
  curse: "저주",
  swift_strides: "신속",
  fervor: "열정",
  healing_reduction: "치유 감소",
  thorns: "가시",
  radiance: "광휘",
  smite: "선고",
  cooldown_cap: "쿨감 한도",
  shield_boost: "보호막 강화",
  cc_enhance: "CC 강화",
  on_hit: "온힛",
  burst_amp: "폭딜 증폭",
  sustain_drain: "지속 흡혈",
};

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export function initials(name: string): string {
  const t = name.trim();
  if (!t) return "ER";
  // Korean: first 1-2 syllables; Latin: first letters of words
  if (/[가-힣]/.test(t)) return t.slice(0, 2);
  return t
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
