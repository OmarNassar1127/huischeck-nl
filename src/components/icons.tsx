// SVG icon set — no emoji icons anywhere. 24x24 viewBox, stroke = currentColor.
import type { ReactNode } from "react";

export interface IconProps {
  className?: string;
}

function Svg({
  className,
  children,
  strokeWidth = 1.8,
}: {
  className?: string;
  children: ReactNode;
  strokeWidth?: number;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const HomeIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M4 11l8-7 8 7" />
    <path d="M6 10v9h12v-9" />
  </Svg>
);

export const PlusIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const CompareIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <rect x="4" y="4" width="7" height="16" rx="1.5" />
    <rect x="13" y="4" width="7" height="16" rx="1.5" />
  </Svg>
);

export const SettingsIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.5v3M12 18.5v3M21.5 12h-3M5.5 12h-3M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1M18.4 18.4l-2.1-2.1M7.7 7.7L5.6 5.6" />
  </Svg>
);

export const CheckIcon = (p: IconProps) => (
  <Svg className={p.className} strokeWidth={2.2}>
    <path d="M5 12.5l4.5 4.5L19 6.5" />
  </Svg>
);

export const XIcon = (p: IconProps) => (
  <Svg className={p.className} strokeWidth={2.2}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

export const DashIcon = (p: IconProps) => (
  <Svg className={p.className} strokeWidth={2.2}>
    <path d="M6 12h12" />
  </Svg>
);

export const AlertIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M12 4l9 16H3z" />
    <path d="M12 10v5M12 17.5v.01" />
  </Svg>
);

export const CarIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M5 16l1.4-5.2A2 2 0 018.3 9.3h7.4a2 2 0 011.9 1.5L19 16" />
    <path d="M3 16h18v3a1 1 0 01-1 1h-2a1 1 0 01-1-1v-1H7v1a1 1 0 01-1 1H4a1 1 0 01-1-1z" />
    <path d="M7 13h.01M17 13h.01" />
  </Svg>
);

export const TransitIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <rect x="6" y="3" width="12" height="14" rx="2.5" />
    <path d="M6 11h12M9.5 21l1.5-4M14.5 21L13 17" />
    <path d="M9 14h.01M15 14h.01" />
  </Svg>
);

export const BikeIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <circle cx="6" cy="17" r="3" />
    <circle cx="18" cy="17" r="3" />
    <path d="M6 17l4-8h5l3 8M10 9l-1.5-3H6.5M13 9l3 .5" />
  </Svg>
);

export const MapPinIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M12 21s-6.5-5.5-6.5-10.5A6.5 6.5 0 0112 4a6.5 6.5 0 016.5 6.5C18.5 15.5 12 21 12 21z" />
    <circle cx="12" cy="10.5" r="2.3" />
  </Svg>
);

export const CartIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M3 4h2l2.4 11.2A2 2 0 009.3 17h7.8a2 2 0 002-1.6L21 8H6" />
    <circle cx="9.5" cy="20" r="1.3" />
    <circle cx="17" cy="20" r="1.3" />
  </Svg>
);

export const RefreshIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M3.5 12a8.5 8.5 0 0114.8-5.7M20.5 12a8.5 8.5 0 01-14.8 5.7" />
    <path d="M18 3v4h-4M6 21v-4h4" />
  </Svg>
);

export const TrashIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M4 7h16M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2M6 7l1 13a1 1 0 001 1h8a1 1 0 001-1l1-13" />
  </Svg>
);

export const ArrowLeftIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </Svg>
);

export const ExternalIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M14 5h5v5M19 5l-8 8M19 13v5a1 1 0 01-1 1H6a1 1 0 01-1-1V6a1 1 0 011-1h5" />
  </Svg>
);

export const ImageIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
    <circle cx="9" cy="10" r="1.8" />
    <path d="M5 18l5-5 4 3 3-2.5 4 4" />
  </Svg>
);

export const SpinnerIcon = (p: IconProps) => (
  <svg
    className={p.className}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" />
    <path
      d="M21 12a9 9 0 00-9-9"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);

export const BoltIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M13 3L5 13h6l-1 8 8-10h-6z" />
  </Svg>
);

export const RulerIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <rect x="3" y="8" width="18" height="8" rx="1.5" />
    <path d="M7 8v3M11 8v4M15 8v3M19 8v4" />
  </Svg>
);

export const BedIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M3 8v11M3 13h18v6M21 19v-4a2 2 0 00-2-2h-7" />
    <path d="M7 13v-1.5a1 1 0 011-1h2a1 1 0 011 1V13" />
  </Svg>
);

export const BuildingIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <rect x="5" y="3" width="14" height="18" rx="1.5" />
    <path d="M9 7h.01M15 7h.01M9 11h.01M15 11h.01M9 15h.01M15 15h.01M10 21v-3h4v3" />
  </Svg>
);

export const CalendarIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <rect x="4" y="5" width="16" height="16" rx="2" />
    <path d="M4 9h16M9 3v4M15 3v4" />
  </Svg>
);

export const ScrollIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M7 4h10a2 2 0 012 2v12a2 2 0 002 2H8a2 2 0 01-2-2V6a2 2 0 00-2-2h3z" />
    <path d="M9 9h6M9 13h6M9 17h3" />
  </Svg>
);

export const EuroIcon = (p: IconProps) => (
  <Svg className={p.className}>
    <path d="M4 10h12M4 14h11" />
    <path d="M19 6a7.7 7.7 0 00-5.2-2A7.9 7.9 0 006 12c0 4.4 3.5 8 7.8 8 2 0 3.8-.8 5.2-2" />
  </Svg>
);

export function LogoMark() {
  return (
    <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-brand-500">
      <svg
        viewBox="0 0 24 24"
        className="h-[18px] w-[18px]"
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
    </span>
  );
}
