import type { ReactNode } from "react";
import type { ComponentId, ExampleId } from "./site";

interface IconProps {
  readonly size?: number;
  readonly className?: string;
}

function Svg({ size = 16, className, children }: IconProps & { readonly children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

const RAIL_PATHS: Record<ComponentId, ReactNode> = {
  overview: (
    <>
      <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1.25" />
      <rect x="9" y="2.5" width="4.5" height="4.5" rx="1.25" />
      <rect x="2.5" y="9" width="4.5" height="4.5" rx="1.25" />
      <rect x="9" y="9" width="4.5" height="4.5" rx="1.25" />
    </>
  ),
  surface: <rect x="2.5" y="3.5" width="11" height="9" rx="2.5" />,
  materials: (
    <>
      <circle cx="6" cy="8" r="3.75" />
      <circle cx="10" cy="8" r="3.75" />
    </>
  ),
  morph: (
    <>
      <circle cx="4.25" cy="8" r="3.1" />
      <circle cx="11.75" cy="8" r="3.1" />
    </>
  ),
  "page-control": <path d="M3 8h.1M8 8h.1M13 8h.1" strokeWidth="2.6" />,
  popover: <path d="M3 5h3l2-2 2 2h3q1 0 1 1v6q0 1-1 1H3q-1 0-1-1V6q0-1 1-1ZM5 8h6M5 10.5h3" />,
  "action-sheet": (
    <>
      <rect x="2" y="2" width="12" height="8" rx="3" />
      <path d="M4 13h8M5 6h6" />
    </>
  ),
  button: <rect x="1.75" y="5" width="12.5" height="6" rx="3" />,
  switch: (
    <>
      <rect x="1.75" y="4.5" width="12.5" height="7" rx="3.5" />
      <circle cx="10.75" cy="8" r="2" />
    </>
  ),
  slider: (
    <>
      <path d="M2 8h5.25M11.75 8H14" />
      <circle cx="9.5" cy="8" r="2.25" />
    </>
  ),
  segmented: (
    <>
      <rect x="1.75" y="4.5" width="12.5" height="7" rx="3.5" />
      <rect x="3.25" y="6" width="5" height="4" rx="2" />
    </>
  ),
  toolbar: (
    <>
      <rect x="1.75" y="4.5" width="12.5" height="7" rx="3.5" />
      <path d="M5.25 8h.01M8 8h.01M10.75 8h.01" strokeWidth="1.75" />
    </>
  ),
  "tab-bar": (
    <>
      <path d="M2.5 2.5h11M2.5 5.5h7" />
      <rect x="1.75" y="9" width="12.5" height="5" rx="2.5" />
    </>
  ),
  menu: (
    <>
      <rect x="3" y="2.5" width="10" height="11" rx="2.5" />
      <path d="M5.5 6h5M5.5 8.5h5M5.5 11h3" />
    </>
  ),
  select: (
    <>
      <rect x="1.75" y="4.5" width="12.5" height="7" rx="3.5" />
      <path d="M4.5 8h4M10.25 7l1.25-1.25L12.75 7M10.25 9l1.25 1.25L12.75 9" />
    </>
  ),
  dialog: (
    <>
      <rect x="2" y="3" width="12" height="10" rx="3" />
      <path d="M4.75 6.25h6.5M4.75 9.75h2.75M8.75 9.75h2.5" />
    </>
  ),
  callout: (
    <path d="M4 3h8a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H9l-2 2-1.5-2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
  ),
  search: (
    <>
      <circle cx="7" cy="7" r="4.25" />
      <path d="M10.25 10.25 13.5 13.5" />
    </>
  ),
  composer: (
    <>
      <rect x="1.75" y="4.5" width="12.5" height="7" rx="3.5" />
      <path d="M10.75 9.5v-3M9.5 7.6l1.25-1.25L12 7.6" />
    </>
  ),
};

export function ComponentIcon({
  id,
  size = 16,
  className,
}: IconProps & { readonly id: ComponentId }) {
  return (
    <Svg size={size} className={className}>
      {RAIL_PATHS[id]}
    </Svg>
  );
}

const EXAMPLE_PATHS: Record<ExampleId, ReactNode> = {
  photos: (
    <>
      <rect x="2" y="3" width="12" height="10" rx="2.25" />
      <path d="M2.5 11 6 7.9l2.2 1.9L10.3 8l3.2 2.9M5.3 5.9h.1" />
    </>
  ),
  "lock-screen": (
    <>
      <rect x="4" y="1.75" width="8" height="12.5" rx="2.25" />
      <path d="M6.25 5.25h3.5M7 11.75h2" />
    </>
  ),
  music: (
    <>
      <path d="M6 11.5V3.9l7-1.4v7.6M6 6.4l7-1.4" />
      <circle cx="4.25" cy="11.6" r="1.75" />
      <circle cx="11.25" cy="10.2" r="1.75" />
    </>
  ),
};

export function ExampleIcon({ id, size = 16 }: IconProps & { readonly id: ExampleId }) {
  return <Svg size={size}>{EXAMPLE_PATHS[id]}</Svg>;
}

export function PlusIcon({ size = 16 }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M8 3.5v9M3.5 8h9" />
    </Svg>
  );
}

export function BackIcon({ size = 16 }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M10 3.5 5.5 8l4.5 4.5" />
    </Svg>
  );
}

export function ForwardIcon({ size = 16 }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M6 3.5 10.5 8 6 12.5" />
    </Svg>
  );
}

export function ShareIcon({ size = 16 }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M8 2.5v8M5 5.5l3-3 3 3" />
      <path d="M4 8.5v4a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-4" />
    </Svg>
  );
}

export function MoreIcon({ size = 16 }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M4 8h.01M8 8h.01M12 8h.01" strokeWidth="2" />
    </Svg>
  );
}

export function HomeTabIcon({ size = 28 }: IconProps) {
  return (
    <Svg size={size}>
      <path d="m1.25 7.2 6.3-5.13q.45-.37.9 0l6.3 5.13" strokeWidth="1.15" />
      <rect
        x="11.95"
        y="2.55"
        width="1.55"
        height="3.15"
        rx=".26"
        fill="currentColor"
        stroke="none"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        stroke="none"
        d="M2.55 7.55 7.8 3.27q.2-.17.4 0l5.25 4.28v5.48q0 1.2-1.2 1.2h-8.5q-1.2 0-1.2-1.2ZM6.35 13.15h3.3V9.57q0-.42-.42-.42H6.77q-.42 0-.42.42Z"
      />
    </Svg>
  );
}

export function ProfileTabIcon({ size = 28 }: IconProps) {
  return (
    <Svg size={size}>
      <circle cx="8" cy="8" r="5.85" strokeWidth="1" />
      <g fill="currentColor" stroke="none">
        <circle cx="8" cy="6.35" r="2.32" />
        <path d="M3.55 11.6C4.36 8.67 11.64 8.67 12.45 11.6A5.78 5.78 0 0 1 3.55 11.6Z" />
      </g>
    </Svg>
  );
}

export function LibraryTabIcon({ size = 28 }: IconProps) {
  return (
    <Svg size={size}>
      <rect x="2.5" y="2.5" width="3" height="11" rx=".75" />
      <rect x="6.5" y="2.5" width="3" height="11" rx=".75" />
      <path d="m10.75 3.25 2.75.75-2.5 9.5-2.75-.75" />
    </Svg>
  );
}

export function SettingsTabIcon({ size = 28 }: IconProps) {
  return (
    <Svg size={size}>
      <circle cx="8" cy="8" r="2.25" />
      <path d="M8 1.75v2M8 12.25v2M1.75 8h2M12.25 8h2M3.6 3.6 5 5M11 11l1.4 1.4M3.6 12.4 5 11M11 5l1.4-1.4" />
    </Svg>
  );
}

export function CopyIcon({ size = 13 }: IconProps) {
  return (
    <Svg size={size}>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.75" />
      <path d="M3.5 10.5H3a1.5 1.5 0 0 1-1.5-1.5V3A1.5 1.5 0 0 1 3 1.5h6A1.5 1.5 0 0 1 10.5 3v.5" />
    </Svg>
  );
}

export function CheckIcon({ size = 13 }: IconProps) {
  return (
    <Svg size={size}>
      <path className="check-path" pathLength={1} d="M3.25 8.5 6.5 11.75 13 4.5" />
    </Svg>
  );
}

export function TerminalIcon({ size = 14 }: IconProps) {
  return (
    <Svg size={size}>
      <rect x="2" y="2.5" width="12" height="11" rx="2" />
      <path d="m5 6.5 2 1.75L5 10M8.5 10h2.5" />
    </Svg>
  );
}

export function FileIcon({ size = 14 }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M4.25 2h5.25L13 5.5V13a1 1 0 0 1-1 1H4.25a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z" />
      <path d="M9.5 2v3.5H13" />
    </Svg>
  );
}

export type SocialIconId = "github" | "twitter" | "discord" | "email" | "globe" | "download";

export function SocialIcon({
  id,
  size = 14,
  className,
}: IconProps & { readonly id: SocialIconId }) {
  switch (id) {
    case "github":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className={className}
        >
          <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.69-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.79-.01 3.17 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
        </svg>
      );
    case "twitter":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className={className}
        >
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case "discord":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className={className}
        >
          <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.028C.533 9.046-.32 13.58.099 18.058a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.11 13.11 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.128 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.363 1.225 1.993a.076.076 0 0 0 .084.029 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.055c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.029ZM8.02 15.331c-1.183 0-2.157-1.086-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.419 0 1.333-.956 2.419-2.157 2.419Zm7.975 0c-1.183 0-2.157-1.086-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.419 0 1.333-.946 2.419-2.157 2.419Z" />
        </svg>
      );
    case "email":
      return (
        <Svg size={size} className={className}>
          <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1.75" />
          <path d="m2.5 4.25 5.5 4.25 5.5-4.25" />
        </Svg>
      );
    case "globe":
      return (
        <Svg size={size} className={className}>
          <circle cx="8" cy="8" r="5.75" />
          <path d="M2.5 8h11M8 2.25a8.5 8.5 0 0 1 0 11.5M8 2.25a8.5 8.5 0 0 0 0 11.5" />
        </Svg>
      );
    case "download":
      return (
        <Svg size={size} className={className}>
          <path d="M8 2.5v7.75M5 7.5 8 10.5l3-3M2.75 12.75h10.5" />
        </Svg>
      );
  }
}
