"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronRight,
  Clock,
  Database,
  Layers,
  LayoutGrid,
  RefreshCw,
  Rss,
  SquarePlus,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The management views and how each is reached.
 *
 * One list drives all three ways in: the permanent sidebar on a wide display,
 * the tab strip on a portrait tablet, and the "Manage library" rows on the
 * phone's overview. Icons are components, which cannot cross from a server
 * page into a client one, so the list lives here and callers name a view by
 * its key.
 */
export type ManageView =
  | "overview"
  | "add"
  | "updates"
  | "categories"
  | "sources"
  | "storage"
  | "activity";

export const MANAGE_VIEWS: {
  key: ManageView;
  href: string;
  label: string;
  short: string;
  Icon: LucideIcon;
}[] = [
  {
    key: "overview",
    href: "/manage",
    label: "Overview",
    short: "Overview",
    Icon: LayoutGrid,
  },
  {
    key: "add",
    href: "/manage/add",
    label: "Add apps & Import",
    short: "Add & Import",
    Icon: SquarePlus,
  },
  {
    key: "updates",
    href: "/manage/updates",
    label: "Updates",
    short: "Updates",
    Icon: RefreshCw,
  },
  {
    key: "categories",
    href: "/manage/categories",
    label: "Categories",
    short: "Categories",
    Icon: Layers,
  },
  {
    key: "sources",
    href: "/manage/sources",
    label: "Sources",
    short: "Sources",
    Icon: Rss,
  },
  {
    key: "storage",
    href: "/manage/storage",
    label: "Storage",
    short: "Storage",
    Icon: Database,
  },
  {
    key: "activity",
    href: "/manage/activity",
    label: "Activity",
    short: "Activity",
    Icon: Clock,
  },
];

/** A number beside a view; `warn` draws it amber, like the overview tile. */
export type NavBadge = { value: number; warn?: boolean };
export type NavBadges = Partial<Record<ManageView, NavBadge>>;

function activeView(pathname: string): ManageView {
  const hit = MANAGE_VIEWS.slice(1).find(
    (v) => pathname === v.href || pathname.startsWith(v.href + "/"),
  );
  return hit ? hit.key : "overview";
}

function Badge({ badge, className }: { badge?: NavBadge; className?: string }) {
  if (!badge || badge.value <= 0) return null;
  return (
    <span
      className={cn(
        "inline-flex min-w-[1.75rem] shrink-0 items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
        badge.warn
          ? "bg-[var(--warn)] text-black"
          : "bg-[var(--pill)] text-[color:var(--muted-2)]",
        className,
      )}
    >
      {badge.value}
    </span>
  );
}

/** The permanent menu on a wide display (lg and up). */
export function ManageSidebar({ badges }: { badges: NavBadges }) {
  const on = activeView(usePathname());
  return (
    <nav aria-label="Manage store" className="flex flex-col gap-1">
      <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--muted)]">
        Manage store
      </p>
      {MANAGE_VIEWS.map(({ key, href, label, Icon }) => {
        const active = key === on;
        return (
          <Link
            key={key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors",
              active
                ? "bg-gradient-to-r from-[#3d5bff] to-[#6a4dff] text-white shadow-[0_4px_18px_rgba(80,90,255,0.35)]"
                : "text-[color:var(--muted-2)] hover:bg-[var(--card-2)] hover:text-white",
            )}
          >
            <Icon size={19} className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <Badge badge={badges[key]} />
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * The views as a row of tabs, for a portrait tablet: too narrow for a
 * sidebar, wide enough that a back-and-forth through the overview would be a
 * wasted step. Wraps rather than scrolling sideways, so every view is in
 * sight at once.
 */
export function ManageTabs({ badges }: { badges: NavBadges }) {
  const on = activeView(usePathname());
  return (
    <nav aria-label="Manage store" className="flex flex-wrap gap-2">
      {MANAGE_VIEWS.map(({ key, href, short, Icon }) => {
        const active = key === on;
        return (
          <Link
            key={key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
              active
                ? "border-transparent bg-gradient-to-r from-[#3d5bff] to-[#6a4dff] text-white"
                : "border-[color:var(--border)] bg-[var(--card)] text-[color:var(--muted-2)] hover:bg-[var(--card-2)]",
            )}
          >
            <Icon size={16} className="shrink-0" />
            {short}
            <Badge
              badge={badges[key]}
              className="min-w-[1.5rem] px-1.5 text-[11px]"
            />
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * "Manage library" on the overview of a phone or portrait tablet: one row per
 * view, with its count, leading to that view's own page.
 */
export function ManageLibraryRows({ badges }: { badges: NavBadges }) {
  return (
    <ul className="grid gap-2 md:grid-cols-2">
      {MANAGE_VIEWS.slice(1).map(({ key, href, label, Icon }) => (
        <li key={key}>
          <Link
            href={href}
            className="flex min-h-14 items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-[var(--card)] px-3 transition-colors hover:bg-[var(--card-2)]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--pill)] text-[color:var(--accent-text)]">
              <Icon size={19} />
            </span>
            <span className="min-w-0 flex-1 truncate text-base font-semibold">
              {label}
            </span>
            <Badge badge={badges[key]} />
            <ChevronRight
              size={18}
              className="shrink-0 text-[color:var(--muted)]"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
