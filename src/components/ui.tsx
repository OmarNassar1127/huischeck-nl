import type { ReactNode } from "react";
import { cx } from "@/lib/format";

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">
            {subtitle}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function SectionCard({
  title,
  icon,
  action,
  children,
  className,
}: {
  title?: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cx(
        "rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-sm sm:p-5",
        className,
      )}
    >
      {(title || action) && (
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {icon && <span className="text-brand-500">{icon}</span>}
            {title && (
              <h2 className="text-base font-semibold tracking-tight">
                {title}
              </h2>
            )}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** A SectionCard whose body collapses behind its title — native <details>. */
export function CollapsibleCard({
  title,
  icon,
  defaultOpen = false,
  children,
}: {
  title: string;
  icon?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details
      open={defaultOpen}
      className="group rounded-[var(--radius-card)] border border-line bg-surface shadow-sm"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden sm:p-5">
        <div className="flex items-center gap-2">
          {icon && <span className="text-brand-500">{icon}</span>}
          <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        </div>
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0 text-ink-soft transition-transform duration-200 group-open:rotate-180"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="px-4 pb-4 sm:px-5 sm:pb-5">{children}</div>
    </details>
  );
}

/**
 * A controlled accordion section: a header button (with an `id` to scroll to)
 * that shows a one-line `summary` when collapsed, and a body that expands with
 * a smooth height + opacity transition. Open state is owned by the parent so a
 * scorecard tile can open it. The `grid-template-rows: 0fr → 1fr` technique
 * animates to the content's natural height without a fixed max-height; the
 * global prefers-reduced-motion rule neutralises the transition.
 *
 * `CollapsibleCard` (native <details>) is left in place for its other callers.
 */
export function AccordionSection({
  id,
  title,
  icon,
  summary,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  icon?: ReactNode;
  summary?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 rounded-[var(--radius-card)] border border-line bg-surface shadow-sm"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 p-4 text-left sm:p-5"
      >
        <div className="flex min-w-0 items-center gap-2">
          {icon && <span className="shrink-0 text-brand-500">{icon}</span>}
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">{title}</h2>
            {summary && !open && (
              <p className="mt-0.5 truncate text-xs text-ink-soft">{summary}</p>
            )}
          </div>
        </div>
        <svg
          viewBox="0 0 24 24"
          className={cx(
            "h-4 w-4 shrink-0 text-ink-soft transition-transform duration-200",
            open && "rotate-180",
          )}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <div
        className="grid transition-[grid-template-rows] duration-300 ease-out"
        style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      >
        <div
          className={cx(
            "overflow-hidden transition-opacity duration-200",
            open ? "opacity-100" : "opacity-0",
          )}
          aria-hidden={!open}
        >
          <div className="px-4 pb-4 sm:px-5 sm:pb-5">{children}</div>
        </div>
      </div>
    </section>
  );
}

type Tone = "info" | "brand" | "warn" | "error" | "success";

const TONE_CLS: Record<Tone, string> = {
  info: "border-line bg-surface-2 text-ink-soft",
  brand: "border-brand-100 bg-brand-50 text-brand-700",
  warn: "border-warn/25 bg-warn-soft text-warn",
  error: "border-fail/25 bg-fail-soft text-fail",
  success: "border-pass/25 bg-pass-soft text-pass",
};

export function Banner({
  tone = "info",
  icon,
  children,
  className,
}: {
  tone?: Tone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed",
        TONE_CLS[tone],
        className,
      )}
    >
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon?: ReactNode;
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
      {icon && <div className="mb-3 text-ink-faint">{icon}</div>}
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-ink-soft">
        {message}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** A label/value pair used across the report. */
export function DataPoint({
  label,
  value,
  icon,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-xs font-medium text-ink-soft">
        {icon}
        {label}
      </div>
      <div className="tnum mt-1 text-[15px] font-semibold text-ink">{value}</div>
    </div>
  );
}
