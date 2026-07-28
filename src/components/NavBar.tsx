"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  CompareIcon,
  HomeIcon,
  type IconProps,
  LogoMark,
  PlusIcon,
  SettingsIcon,
} from "@/components/icons";
import { cx } from "@/lib/format";

interface NavLink {
  href: string;
  label: string;
  Icon: (p: IconProps) => React.ReactElement;
  exact?: boolean;
}

const LINKS: NavLink[] = [
  { href: "/", label: "Dashboard", Icon: HomeIcon, exact: true },
  { href: "/add", label: "Add", Icon: PlusIcon },
  { href: "/compare", label: "Compare", Icon: CompareIcon },
  { href: "/settings", label: "Settings", Icon: SettingsIcon },
];

/** Sign-out glyph — kept local so NavBar does not depend on icons.tsx. */
function LogoutIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M15 17l5-5-5-5" />
      <path d="M20 12H9" />
      <path d="M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4" />
    </svg>
  );
}

export function NavBar({ username }: { username: string }) {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Navigate to /login regardless — worst case the cookie lingers and
      // the next request is rejected by the session check.
    }
    window.location.assign("/login");
  }

  return (
    <div className="sticky top-0 z-30 bg-canvas px-3 pt-3 pb-2 sm:px-4">
      <nav className="mx-auto flex max-w-5xl items-center justify-between gap-2 rounded-2xl border border-line bg-surface/90 px-2.5 py-2 shadow-[0_10px_34px_-16px_rgba(16,48,44,0.45)] backdrop-blur sm:px-3.5">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-xl px-1.5 py-1 transition-colors hover:bg-surface-2"
        >
          <LogoMark />
          <span className="text-[15px] font-semibold tracking-tight">
            huischeck
          </span>
        </Link>

        <div className="flex items-center gap-1 sm:gap-2">
          <ul className="flex items-center gap-0.5">
            {LINKS.map((link) => {
              const active = link.exact
                ? pathname === link.href
                : pathname.startsWith(link.href);
              const { Icon } = link;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={cx(
                      "flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium transition-colors sm:px-3",
                      active
                        ? "bg-brand-50 text-brand-700"
                        : "text-ink-soft hover:bg-surface-2 hover:text-ink",
                    )}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                    <span className="hidden sm:inline">{link.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center gap-1 border-l border-line pl-1 sm:pl-2">
            <span
              className="hidden max-w-[12ch] truncate text-sm font-medium text-ink-soft sm:inline"
              title={username}
            >
              {username}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              aria-label="Sign out"
              className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-ink-soft transition-colors hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-60 sm:px-3"
            >
              <LogoutIcon className="h-[18px] w-[18px]" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </nav>
    </div>
  );
}
