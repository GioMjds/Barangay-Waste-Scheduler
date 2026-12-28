import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import { Icon, type IconName } from "./icons";

export function cx(...parts: Array<string | false | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cx("animate-spin", className)}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-green-800 text-white shadow-sm hover:bg-green-900 active:bg-green-950",
  secondary:
    "bg-white text-stone-800 shadow-sm ring-1 ring-stone-300 hover:bg-stone-50 hover:ring-stone-400",
  danger:
    "bg-white text-red-700 shadow-sm ring-1 ring-red-300 hover:bg-red-50 hover:ring-red-400",
  ghost: "text-green-900 hover:bg-green-900/5",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  type = "button",
  disabled,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "md" | "sm";
  loading?: boolean;
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx(
        "inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-bold transition duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55",
        size === "md" ? "min-h-12 px-5 text-base" : "min-h-11 px-4 text-sm",
        BUTTON_VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}

export function Card({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cx(
        "rounded-3xl bg-white shadow-card ring-1 ring-stone-900/5",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

type BadgeTone = "green" | "amber" | "red" | "stone" | "sky" | "violet" | "emerald";

const BADGE_TONES: Record<BadgeTone, string> = {
  green: "bg-green-100 text-green-950 ring-green-700/20",
  emerald: "bg-emerald-100 text-emerald-950 ring-emerald-600/25",
  amber: "bg-amber-100 text-amber-950 ring-amber-600/25",
  red: "bg-red-100 text-red-900 ring-red-600/25",
  stone: "bg-stone-200 text-stone-800 ring-stone-500/20",
  sky: "bg-sky-100 text-sky-950 ring-sky-600/25",
  violet: "bg-violet-100 text-violet-950 ring-violet-600/25",
};

export function Badge({
  tone = "stone",
  icon,
  className,
  children,
}: {
  tone?: BadgeTone;
  icon?: IconName;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset",
        BADGE_TONES[tone],
        className,
      )}
    >
      {icon ? <Icon name={icon} className="h-3.5 w-3.5" /> : null}
      {children}
    </span>
  );
}

/** Shared form-control styling: 16px text avoids iOS focus zoom. */
export const controlClass =
  "min-h-12 w-full rounded-xl bg-white px-4 text-base text-stone-900 shadow-inner ring-1 ring-stone-300 transition placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-green-700 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400";

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative block">
      <select
        className={cx(controlClass, "cursor-pointer appearance-none pr-11", className)}
        {...props}
      >
        {children}
      </select>
      <Icon
        name="chevD"
        className="pointer-events-none absolute top-1/2 right-3.5 h-5 w-5 -translate-y-1/2 text-stone-500"
      />
    </span>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-bold text-stone-800">
        {label}
      </label>
      {children}
      {hint ? <p className="text-sm text-stone-500">{hint}</p> : null}
      {error ? (
        <p role="alert" className="text-sm font-medium text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cx("animate-pulse rounded-xl bg-stone-200/80", className)}
    />
  );
}

export function ErrorState({
  message,
  onRetry,
  compact = false,
}: {
  message: string;
  onRetry?: () => void;
  compact?: boolean;
}) {
  return (
    <div
      role="alert"
      className={cx(
        "flex flex-col gap-3 rounded-2xl bg-red-50 text-red-900 ring-1 ring-red-200",
        compact ? "p-3" : "p-4 sm:p-5",
      )}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-red-600 text-white">
          <Icon name="alert" className="h-5 w-5" />
        </span>
        <p className="pt-1.5 text-sm font-medium sm:text-base">{message}</p>
      </div>
      {onRetry ? (
        <Button
          variant="secondary"
          size="sm"
          className="self-start bg-white"
          onClick={onRetry}
        >
          <Icon name="refresh" className="h-4 w-4" />
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  children,
}: {
  icon: IconName;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-stone-300/80 bg-white/60 px-5 py-10 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-green-800/10 text-green-900">
        <Icon name={icon} className="h-7 w-7" />
      </span>
      <p className="text-lg font-bold text-stone-800">{title}</p>
      {description ? (
        <p className="max-w-sm text-sm text-stone-500 sm:text-base">
          {description}
        </p>
      ) : null}
      {children}
    </div>
  );
}
