import type { ReactNode } from "react";

export type IconName =
  | "truck"
  | "calendar"
  | "clock"
  | "pin"
  | "leaf"
  | "bottle"
  | "trash"
  | "alert"
  | "bell"
  | "check"
  | "x"
  | "chevD"
  | "chevL"
  | "chevR"
  | "info"
  | "flag"
  | "home"
  | "sliders"
  | "file"
  | "logout"
  | "eye"
  | "eyeOff"
  | "arrowR"
  | "refresh"
  | "user"
  | "tag"
  | "share"
  | "mail"
  | "lock"
  | "plus"
  | "sparkle";

const PATHS: Record<IconName, ReactNode> = {
  truck: (
    <>
      <path d="M2 6h11v9H2z" />
      <path d="M13 9h4l3 3v3h-7" />
      <path d="M2 18.5h2M8.5 18.5h5M18 18.5h4" />
      <circle cx="6" cy="17.8" r="1.9" />
      <circle cx="16.8" cy="17.8" r="1.9" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-6.5-5.4-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21z" />
      <circle cx="12" cy="10.2" r="2.4" />
    </>
  ),
  leaf: (
    <>
      <path d="M4.5 19.5C12 20 19 14.5 19.7 4.3 10 5 4.8 10.2 4.5 19.5z" />
      <path d="M4.5 19.5c2.5-5.5 6-9.5 10.5-12" />
    </>
  ),
  bottle: (
    <>
      <path d="M9.5 3h5" />
      <path d="M10.5 3v3L8.6 9.2V19a2 2 0 0 0 2 2h2.8a2 2 0 0 0 2-2V9.2L13.5 6V3" />
      <path d="M8.6 13.5h6.8" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16M9.5 7V4h5v3M6.5 7l.8 13h9.4L17.5 7" />
      <path d="M10 11v5.5M14 11v5.5" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3.5 3 20h18z" />
      <path d="M12 10v4.5" />
      <path d="M12 17.2h.01" />
    </>
  ),
  bell: (
    <>
      <path d="M6 10a6 6 0 0 1 12 0c0 4.5 1.8 5.8 1.8 5.8H4.2S6 14.5 6 10z" />
      <path d="M10.2 19.5a2 2 0 0 0 3.6 0" />
    </>
  ),
  check: <path d="M4 12.5l5 5L20 6.5" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  chevD: <path d="M6 9.5l6 6 6-6" />,
  chevL: <path d="M14.5 6L8.5 12l6 6" />,
  chevR: <path d="M9.5 6l6 6-6 6" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 7.8h.01" />
    </>
  ),
  flag: (
    <>
      <path d="M5 21V4" />
      <path d="M5 4h11.5l-2.5 4 2.5 4H5" />
    </>
  ),
  home: (
    <>
      <path d="M4 11.5 12 4l8 7.5" />
      <path d="M6.5 9.5V20h11V9.5" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h8M17 7h3M4 12h3M12 12h8M4 17h10M19 17h1" />
      <circle cx="14.5" cy="7" r="2.2" />
      <circle cx="9.5" cy="12" r="2.2" />
      <circle cx="16.5" cy="17" r="2.2" />
    </>
  ),
  file: (
    <>
      <path d="M7 3h6.5L19 8.5V21H7z" />
      <path d="M13.5 3v5.5H19" />
      <path d="M10 13h5M10 17h5" />
    </>
  ),
  logout: (
    <>
      <path d="M14 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
      <path d="M10 8l-4 4 4 4M6 12h11" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M4 4l16 16" />
      <path d="M9.9 6.2A9.5 9.5 0 0 1 12 5.8c6 0 9.5 6.2 9.5 6.2a17.6 17.6 0 0 1-3.3 3.9M6 9a16.9 16.9 0 0 0-3.5 3S6 18.2 12 18.2c1.2 0 2.3-.2 3.3-.5" />
    </>
  ),
  arrowR: <path d="M4 12h15M14 6l6 6-6 6" />,
  refresh: (
    <>
      <path d="M3.5 12a8.5 8.5 0 0 1 14.8-5.7L21 9" />
      <path d="M21 3.5V9h-5.5" />
      <path d="M20.5 12a8.5 8.5 0 0 1-14.8 5.7L3 15" />
      <path d="M3 20.5V15h5.5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.8" />
      <path d="M4.5 20.5c1.2-3.8 4.2-5.7 7.5-5.7s6.3 1.9 7.5 5.7" />
    </>
  ),
  tag: (
    <>
      <path d="M3.5 12.5v-9h9L21 12l-8.5 8.5z" />
      <path d="M7.5 7.5h.01" />
    </>
  ),
  share: (
    <>
      <path d="M12 15V3.5M7.5 7 12 3l4.5 4" />
      <path d="M5 12.5V20h14v-7.5" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2" />
      <path d="M3.5 7.5 12 13l8.5-5.5" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9.5" rx="2" />
      <path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
      <path d="M12 15v2" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  sparkle: (
    <path d="M12 3.5l1.7 4.8 4.8 1.7-4.8 1.7L12 16.5l-1.7-4.8L5.5 10l4.8-1.7z" />
  ),
};

export function Icon({
  name,
  className = "h-5 w-5",
}: {
  name: IconName;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {PATHS[name]}
    </svg>
  );
}
