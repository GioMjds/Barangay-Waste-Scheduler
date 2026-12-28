import type { IconName } from "@/components/icons";

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function todayInManila(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

export function formatDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return date.toLocaleDateString("en-PH", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatTime(value: string): string {
  return value.slice(0, 5);
}

export function formatTimeRange(startTime: string, endTime: string): string {
  return `${formatTime(startTime)} – ${formatTime(endTime)}`;
}

const WASTE_LABELS: Record<string, string> = {
  BIODEGRADABLE: "Biodegradable",
  RECYCLABLE: "Recyclable",
  RESIDUAL: "Residual",
  SPECIAL: "Special",
};

export function formatWasteType(value: string): string {
  return (
    WASTE_LABELS[value] ??
    value.charAt(0) + value.slice(1).toLowerCase()
  );
}

const COLLECTED_BY_LABELS: Record<string, string> = {
  BARANGAY: "Barangay",
  CITY: "City",
};

export function formatCollectedBy(value: string): string {
  return (
    COLLECTED_BY_LABELS[value] ??
    value.charAt(0) + value.slice(1).toLowerCase()
  );
}

export function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("en-PH", { timeZone: "Asia/Manila" });
}

/** Whole days from `today` (Manila) to `date`, both YYYY-MM-DD. */
export function daysUntil(date: string, today = todayInManila()): number {
  const to = Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
  const from = Date.parse(`${today.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(to) || Number.isNaN(from)) return 0;
  return Math.round((to - from) / 86_400_000);
}

export function relativeDayLabel(
  date: string,
  today = todayInManila(),
): string {
  const diff = daysUntil(date, today);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff > 1) return `In ${diff} days`;
  return `${-diff} days ago`;
}

export interface WasteMeta {
  label: string;
  description: string;
  icon: IconName;
  /** Chip classes (tint background, dark text, never colour alone). */
  badgeClass: string;
  /** Solid icon tile classes. */
  tileClass: string;
  /** Thin accent bar class. */
  barClass: string;
}

const FALLBACK_WASTE: WasteMeta = {
  label: "Residual",
  description: "Waste that cannot be recycled or composted.",
  icon: "trash",
  badgeClass: "bg-stone-200 text-stone-900 ring-stone-600/20",
  tileClass: "bg-stone-700 text-white",
  barClass: "bg-stone-500",
};

const WASTE_META: Record<string, WasteMeta> = {
  BIODEGRADABLE: {
    label: "Biodegradable",
    description:
      "Food scraps, fruit peels, vegetable trimmings, leaves and yard waste.",
    icon: "leaf",
    badgeClass: "bg-emerald-100 text-emerald-950 ring-emerald-600/25",
    tileClass: "bg-emerald-600 text-white",
    barClass: "bg-emerald-500",
  },
  RECYCLABLE: {
    label: "Recyclable",
    description:
      "Plastic bottles, cans, glass, paper and cardboard — rinsed and dry.",
    icon: "bottle",
    badgeClass: "bg-sky-100 text-sky-950 ring-sky-600/25",
    tileClass: "bg-sky-600 text-white",
    barClass: "bg-sky-500",
  },
  RESIDUAL: {
    label: "Residual",
    description:
      "Diapers, wrappers, broken ceramics and other waste that can't be recycled or composted.",
    icon: "trash",
    badgeClass: "bg-stone-200 text-stone-900 ring-stone-600/20",
    tileClass: "bg-stone-700 text-white",
    barClass: "bg-stone-500",
  },
  SPECIAL: {
    label: "Special",
    description:
      "Batteries, broken appliances and household hazardous waste — keep separate and ask the barangay.",
    icon: "alert",
    badgeClass: "bg-violet-100 text-violet-950 ring-violet-600/25",
    tileClass: "bg-violet-600 text-white",
    barClass: "bg-violet-500",
  },
};

export function wasteMeta(wasteType: string): WasteMeta {
  const meta = WASTE_META[wasteType];
  if (meta) return meta;
  return { ...FALLBACK_WASTE, label: formatWasteType(wasteType) };
}

export const WASTE_TYPES_ORDER = [
  "BIODEGRADABLE",
  "RECYCLABLE",
  "RESIDUAL",
  "SPECIAL",
] as const;
