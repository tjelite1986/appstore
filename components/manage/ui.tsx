import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Building blocks of the management views, on top of `Panel`/`Pill` from
 * `components/primitives.tsx`. Server-safe: no state, no handlers.
 *
 * The look — dark blue-black cards, a thin cool border, an icon on a tinted
 * plate — comes from the custom properties the manage layout sets on its own
 * subtree (`MANAGE_SCOPE_VARS`), so `Panel`, `Pill` and the client panels
 * inside pick it up without a variant of their own. The rest of the store
 * keeps its true-black theme.
 */

/** Overrides of the store's tokens for the management subtree only. */
export const MANAGE_SCOPE_VARS = {
  "--card": "#0f1220",
  "--card-2": "#181c2e",
  "--pill": "#20253a",
  "--pill-hover": "#2a3049",
  "--border": "rgba(140, 150, 255, 0.13)",
  "--violet": "#8b5cf6",
} as React.CSSProperties;

export const MANAGE_CARD =
  "rounded-2xl border border-[color:var(--border)] bg-[var(--card)]";

/**
 * The page head: the store bag (or the view's icon), a title and one line
 * under it. On a phone and a portrait tablet a sub-view also gets a way back
 * to the overview, because there is no sidebar to go back through.
 */
export function ManageHeader({
  title,
  subtitle,
  icon: Icon = ShoppingBag,
  back = false,
  aside,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  back?: boolean;
  aside?: React.ReactNode;
}) {
  return (
    <header className="relative flex flex-col gap-3">
      {back ? (
        <Link
          href="/manage"
          className="-ml-2 inline-flex min-h-11 w-fit items-center gap-1 rounded-full pl-1 pr-3 text-sm font-medium text-[color:var(--accent-text)] hover:bg-[var(--card-2)] lg:hidden"
        >
          <ChevronLeft size={20} />
          Overview
        </Link>
      ) : null}
      <div className="flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3d6bff] to-[#6a4dff] text-white shadow-[0_6px_24px_rgba(80,90,255,0.35)] sm:h-16 sm:w-16">
          <Icon size={28} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[26px] font-bold leading-tight tracking-tight sm:text-[32px]">
            {title}
          </h1>
          {subtitle ? (
            <p className="truncate text-sm text-[color:var(--muted-2)] sm:text-base">
              {subtitle}
            </p>
          ) : null}
        </div>
        {aside}
      </div>
    </header>
  );
}

export type StatTone = "neutral" | "warn";

/**
 * One headline number: icon plate, label, value, one line under it. A `warn`
 * tile is drawn amber the way the reference marks updates — only when the
 * number is above zero, so the colour is a signal and not decoration.
 */
export function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  href,
  tone = "neutral",
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon: LucideIcon;
  href?: string;
  tone?: StatTone;
}) {
  const warn = tone === "warn";
  const body = (
    <>
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-11 sm:w-11",
          warn
            ? "bg-[color:color-mix(in_srgb,var(--warn),transparent_82%)] text-[color:var(--warn)]"
            : "bg-[var(--pill)] text-[color:var(--accent-text)]",
        )}
      >
        <Icon size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{label}</span>
        <span
          className={cn(
            "mt-0.5 block truncate text-[24px] font-bold leading-tight tabular-nums sm:text-[30px]",
            warn && "text-[color:var(--warn)]",
          )}
        >
          {value}
        </span>
        {sub ? (
          <span className="line-clamp-2 block text-xs text-[color:var(--muted-2)] sm:text-[13px]">
            {sub}
          </span>
        ) : null}
      </span>
      {/* A large faint copy of the icon, standing in for the reference's 3D
          art: one static SVG, no image to load. */}
      <Icon
        aria-hidden
        size={64}
        strokeWidth={1.25}
        className={cn(
          "pointer-events-none absolute -bottom-2 -right-2 hidden opacity-[0.14] sm:block",
          warn ? "text-[color:var(--warn)]" : "text-[color:var(--violet)]",
        )}
      />
    </>
  );
  const cls = cn(
    // Stacked on a phone, where two tiles share 360 px and a value like
    // "1.35 TB" would not fit beside the icon; side by side from sm up.
    "relative flex min-w-0 flex-col items-start gap-2 overflow-hidden rounded-2xl border p-3.5 sm:flex-row sm:gap-3 sm:p-4",
    warn
      ? "border-[color:color-mix(in_srgb,var(--warn),transparent_35%)] bg-[linear-gradient(135deg,rgba(251,191,36,0.16),rgba(251,191,36,0.03))]"
      : "border-[color:var(--border)] bg-[linear-gradient(135deg,var(--card-2),var(--card))]",
  );
  return href ? (
    <Link
      href={href}
      className={cn(cls, "transition-colors hover:brightness-110")}
    >
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** A big square-ish shortcut on the overview: icon, title, one line. */
export function ActionTile({
  href,
  icon: Icon,
  title,
  sub,
  primary = false,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  sub: string;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex min-h-[7.5rem] min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border px-3 py-4 text-center transition-colors",
        primary
          ? "border-transparent bg-gradient-to-br from-[#3d6bff] to-[#5b4dff] text-white shadow-[0_6px_24px_rgba(80,90,255,0.3)] hover:brightness-110"
          : "border-[color:var(--border)] bg-[var(--card-2)] hover:bg-[var(--pill)]",
      )}
    >
      <Icon
        size={26}
        className={primary ? "" : "text-[color:var(--accent-text)]"}
      />
      <span className="text-[15px] font-semibold">{title}</span>
      <span
        className={cn(
          "text-xs leading-snug",
          primary ? "text-white/80" : "text-[color:var(--muted-2)]",
        )}
      >
        {sub}
      </span>
    </Link>
  );
}

/** One "needs attention" line: what, how many, where to deal with it. */
export function AttentionRow({
  href,
  icon: Icon,
  title,
  sub,
  tone = "neutral",
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  sub: string;
  tone?: "neutral" | "warn" | "danger";
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--card-2)]"
      >
        <Icon
          size={22}
          className={cn(
            "shrink-0",
            tone === "warn"
              ? "text-[color:var(--warn)]"
              : tone === "danger"
                ? "text-[color:var(--danger)]"
                : "text-[color:var(--accent-text)]",
          )}
        />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block truncate text-[15px] font-semibold",
              tone === "warn" && "text-[color:var(--warn)]",
              tone === "danger" && "text-[color:var(--danger)]",
            )}
          >
            {title}
          </span>
          <span className="block truncate text-xs text-[color:var(--muted-2)]">
            {sub}
          </span>
        </span>
        <ChevronRight
          size={18}
          className="shrink-0 text-[color:var(--muted)]"
        />
      </Link>
    </li>
  );
}

/** Used share of a disk as a thin bar; nothing is drawn without a figure. */
export function UsageBar({ used, total }: { used: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.max(0, (used / total) * 100)) : 0;
  return (
    <span
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label="Disk used"
      className="block h-2 w-full overflow-hidden rounded-full bg-[var(--pill)]"
    >
      <span
        className="block h-full rounded-full bg-gradient-to-r from-[#3d6bff] to-[#8b5cf6]"
        style={{ width: `${pct}%` }}
      />
    </span>
  );
}
