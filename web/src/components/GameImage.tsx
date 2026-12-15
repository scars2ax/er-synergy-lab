"use client";

import { useEffect, useRef, useState } from "react";
import { cx, initials } from "@/lib/ui";

export interface GameImageProps {
  src?: string | null;
  alt: string;
  /** Text used for the fallback emblem initials (defaults to alt). */
  fallbackText?: string;
  /** Accent color of the fallback emblem (e.g. grade / trait-group color). */
  accent?: string;
  className?: string;
  imgClassName?: string;
  /** object-fit for the image. */
  fit?: "cover" | "contain";
  /** CSS object-position, e.g. "center top" for lobby art. */
  position?: string;
  rounded?: string;
  style?: React.CSSProperties;
  title?: string;
  draggable?: boolean;
}

/**
 * Resilient wrapper for official ER CDN assets.
 * - shimmer while loading
 * - styled emblem fallback on error (never a broken image icon)
 */
export default function GameImage({
  src,
  alt,
  fallbackText,
  accent = "#38bdf8",
  className,
  imgClassName,
  fit = "cover",
  position,
  rounded = "rounded-lg",
  style,
  title,
  draggable = false,
}: GameImageProps) {
  const [state, setState] = useState<"loading" | "loaded" | "error">(src ? "loading" : "error");
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!src) {
      setState("error");
      return;
    }
    setState("loading");
    // Cached images may already be complete before React attaches onLoad.
    const el = imgRef.current;
    if (el && el.complete) setState(el.naturalWidth > 0 ? "loaded" : "error");
  }, [src]);

  return (
    <div
      className={cx("relative overflow-hidden shrink-0", rounded, className)}
      style={style}
      title={title ?? alt}
    >
      {state === "loading" && <div className="absolute inset-0 shimmer" aria-hidden />}
      {state === "error" ? (
        <div
          className="absolute inset-0 flex items-center justify-center select-none"
          style={{
            background: `radial-gradient(circle at 30% 25%, ${accent}40 0%, transparent 60%), linear-gradient(145deg, #172033 0%, #0b1120 100%)`,
            boxShadow: `inset 0 0 0 1px ${accent}55`,
          }}
          role="img"
          aria-label={alt}
        >
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full opacity-25" aria-hidden>
            <polygon points="50,6 92,28 92,72 50,94 8,72 8,28" fill="none" stroke={accent} strokeWidth="2" />
            <polygon points="50,20 80,36 80,64 50,80 20,64 20,36" fill="none" stroke={accent} strokeWidth="1" />
          </svg>
          <span
            className="relative font-black tracking-tight"
            style={{ color: accent, fontSize: "clamp(9px, 32%, 28px)", textShadow: `0 0 10px ${accent}88` }}
          >
            {initials(fallbackText ?? alt)}
          </span>
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imgRef}
          src={src ?? undefined}
          alt={alt}
          loading="lazy"
          decoding="async"
          draggable={draggable}
          referrerPolicy="no-referrer"
          onLoad={() => setState("loaded")}
          onError={() => setState("error")}
          className={cx(
            "h-full w-full transition-opacity duration-300",
            fit === "cover" ? "object-cover" : "object-contain",
            state === "loaded" ? "opacity-100" : "opacity-0",
            imgClassName,
          )}
          style={position ? { objectPosition: position } : undefined}
        />
      )}
    </div>
  );
}
