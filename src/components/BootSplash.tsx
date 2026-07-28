"use client";

import { useEffect, useState } from "react";
import { cx } from "@/lib/format";

/**
 * The "load up" splash — a breathing huischeck mark shown on first paint,
 * then it fades out and unmounts. Server-rendered, so it's visible instantly
 * before hydration; the timers below dismiss it. (Same feel as finance /
 * a boot splash.)
 */
export function BootSplash() {
  const [phase, setPhase] = useState<"show" | "fading" | "gone">("show");

  useEffect(() => {
    const fade = setTimeout(() => setPhase("fading"), 1100);
    const gone = setTimeout(() => setPhase("gone"), 1650);
    return () => {
      clearTimeout(fade);
      clearTimeout(gone);
    };
  }, []);

  if (phase === "gone") return null;

  return (
    <div
      className={cx("boot-splash", phase === "fading" && "is-fading")}
      aria-hidden="true"
    >
      <div className="boot-splash__logo-wrap">
        <div className="boot-splash__halo" />
        <div className="boot-splash__logo">
          <svg
            viewBox="0 0 24 24"
            width="48"
            height="48"
            fill="none"
            stroke="#ffffff"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 11l8-6 8 6" />
            <path d="M6 10v9h12v-9" />
          </svg>
        </div>
      </div>
    </div>
  );
}
