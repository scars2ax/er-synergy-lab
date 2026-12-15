import type { ItemGrade, ItemSlot, StatKey, TraitGroup } from "./types";

export const STAT_LABELS_KO: Record<StatKey, string> = {
  adaptiveForce: "적응형 능력치", moveSpeedRatio: "이동 속도 비율", vision: "시야",
  basicLifeSteal: "생명력 흡수", criticalDamage: "치명타 피해량", healingRatio: "주는 회복 증가",
  ultimateCdr: "궁극기 쿨다운 감소", tacticalCdr: "전술스킬 쿨다운 감소",
  attackPower: "공격력", skillAmp: "스킬 증폭", skillAmpRatio: "스킬 증폭 비율",
  attackSpeedRatio: "공격 속도", criticalStrikeChance: "치명타 확률", maxHp: "최대 체력",
  defense: "방어력", cooldownReduction: "쿨다운 감소", penetrationDefense: "방어 관통",
  penetrationDefenseRatio: "방어 관통 비율", moveSpeed: "이동 속도", lifeSteal: "모든 피해 흡혈",
  hpRegenRatio: "체력 재생", tenacity: "방해 효과 저항", attackRange: "공격 사거리",
};
export const SLOT_LABELS_KO: Record<ItemSlot, string> = {
  Weapon: "무기", Chest: "옷", Head: "머리", Arm: "팔", Leg: "다리",
};
export const GRADE_LABELS_KO: Record<ItemGrade, string> = {
  Epic: "영웅", Legend: "전설", Mythic: "초월",
};
export const TRAIT_GROUP_META: Record<TraitGroup, { nameKo: string; labelKo: string; color: string }> = {
  Havoc: { nameKo: "파괴", labelKo: "파괴", color: "#ef4444" },
  Chaos: { nameKo: "카오스", labelKo: "카오스", color: "#a855f7" },
  Fortification: { nameKo: "저항", labelKo: "저항", color: "#22c55e" },
  Support: { nameKo: "지원", labelKo: "지원", color: "#3b82f6" },
};
