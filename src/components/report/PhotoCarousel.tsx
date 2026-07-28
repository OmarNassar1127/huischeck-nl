"use client";

import { useCallback, useRef, useState } from "react";
import { ArrowLeftIcon } from "@/components/icons";
import { cx } from "@/lib/format";

/**
 * Hero photo carousel for the harvested Funda gallery. Arrows + dots + swipe.
 *
 * These are cloud.funda.nl hotlinks shown client-side (the same kind the card
 * photo already renders), so they normally load — but if one 404s or the CDN
 * refuses it, onError drops that URL from the set and the carousel carries on
 * with the rest. With a single usable image it shows no controls; with none
 * it renders nothing and the caller falls back to the placeholder.
 */
export function PhotoCarousel({
  images,
  alt,
}: {
  images: string[];
  alt: string;
}) {
  // Track which URLs failed so a broken hotlink is skipped, never shown.
  const [dead, setDead] = useState<Set<string>>(() => new Set());
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const live = images.filter((url) => !dead.has(url));
  const count = live.length;
  // Clamp the active index into the live set (an error may have shrunk it).
  const active = count === 0 ? 0 : Math.min(index, count - 1);

  const go = useCallback(
    (next: number) => {
      if (count === 0) return;
      setIndex(((next % count) + count) % count);
    },
    [count],
  );

  const onError = useCallback((url: string) => {
    setDead((prev) => {
      if (prev.has(url)) return prev;
      const nextDead = new Set(prev);
      nextDead.add(url);
      return nextDead;
    });
  }, []);

  if (count === 0) return null;

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartX.current;
    const end = e.changedTouches[0]?.clientX ?? null;
    touchStartX.current = null;
    if (start === null || end === null) return;
    const dx = end - start;
    if (Math.abs(dx) < 40) return; // ignore taps / tiny drags
    go(dx < 0 ? active + 1 : active - 1);
  };

  const current = live[active];

  return (
    <div
      className="group relative aspect-[16/10] w-full overflow-hidden rounded-[var(--radius-card)] bg-surface-2 sm:aspect-[16/9]"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {current && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={current}
          src={current}
          alt={alt}
          loading="lazy"
          onError={() => onError(current)}
          className="h-full w-full object-cover"
        />
      )}

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous photo"
            onClick={() => go(active - 1)}
            className="absolute left-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-surface/80 text-ink shadow-sm backdrop-blur transition hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next photo"
            onClick={() => go(active + 1)}
            className="absolute right-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 rotate-180 items-center justify-center rounded-full bg-surface/80 text-ink shadow-sm backdrop-blur transition hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </button>

          <div className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink/35 px-2 py-1 backdrop-blur">
            {live.map((url, i) => (
              <button
                key={url}
                type="button"
                aria-label={`Go to photo ${i + 1}`}
                aria-current={i === active}
                onClick={() => go(i)}
                className={cx(
                  "h-1.5 rounded-full transition-all",
                  i === active ? "w-4 bg-white" : "w-1.5 bg-white/55",
                )}
              />
            ))}
          </div>

          <span className="tnum absolute right-2.5 top-2.5 rounded-full bg-ink/45 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
            {active + 1} / {count}
          </span>
        </>
      )}
    </div>
  );
}
