"use client";

import type { ItemData } from "@/engine";
import GameImage from "./GameImage";
import { GRADE_CLASS, GRADE_COLOR, GRADE_LABEL_KO, cx } from "@/lib/ui";

export interface ItemIconProps {
  item: Pick<ItemData, "nameKo" | "grade" | "iconUrl">;
  /** pixel size of the square frame */
  size?: number;
  showGradeRibbon?: boolean;
  className?: string;
}

/** Grade-framed official item icon (ER item icons are 2:1-ish, so we contain them inside a square glow frame). */
export default function ItemIcon({ item, size = 56, showGradeRibbon = false, className }: ItemIconProps) {
  return (
    <div
      className={cx("relative rounded-xl overflow-hidden", GRADE_CLASS[item.grade], className)}
      style={{ width: size, height: size }}
    >
      <GameImage
        src={item.iconUrl}
        alt={item.nameKo}
        accent={GRADE_COLOR[item.grade]}
        fit="contain"
        rounded="rounded-none"
        className="absolute inset-[6%]"
      />
      {showGradeRibbon && (
        <span
          className="absolute left-0 top-0 rounded-br-lg px-1.5 py-[1px] text-[9px] font-black text-white shadow"
          style={{ background: GRADE_COLOR[item.grade] }}
        >
          {GRADE_LABEL_KO[item.grade]}
        </span>
      )}
    </div>
  );
}
