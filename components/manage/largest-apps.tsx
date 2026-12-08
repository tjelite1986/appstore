"use client";

import Link from "next/link";
import { MUTED, Thumb } from "@/components/primitives";
import FilterList from "@/components/manage/filter-list";
import { cn } from "@/lib/utils";

export type LargestAppRow = {
  slug: string;
  name: string;
  seed: number;
  icon?: string;
  iconBackground?: string;
  iconFit?: "cover" | "contain";
  /** Already formatted on the server, e.g. "3 versions". */
  versions: string;
  /** Already formatted on the server, e.g. "1.2 GB". */
  size: string;
};

/**
 * The "Largest apps" list on Storage, drawn in the browser from plain rows.
 *
 * Why not server-rendered nodes handed to FilterList like the other lists:
 * one node per app in the library made this page's RSC payload over 300 kB.
 * React Flight then splits a payload that size into lazy chunks, and the page's
 * right-hand column arrived as one of the last of them. When hydration reached
 * the grid before that chunk had been read, the grid suspended and was
 * replayed, and the React that Next 15 bundles (19.2 canary) re-claims a host
 * element's DOM node on replay without rewinding: the grid took its own first
 * column, and the page threw #418 on roughly every other load. Plain rows keep
 * the payload small enough that the columns arrive with the grid. React 19.3
 * fixes the replay itself (see `replayBeginWork`).
 */
export default function LargestApps({ rows }: { rows: LargestAppRow[] }) {
  return (
    <FilterList
      label="Search apps by name"
      placeholder="Search by app name"
      items={rows.map((app) => ({
        key: app.slug,
        text: `${app.name} ${app.slug}`,
        node: (
          <Link
            prefetch={false}
            href={`/app/${app.slug}`}
            className="flex min-h-14 items-center gap-3 px-4 py-2 transition-colors hover:bg-[var(--card-2)]"
          >
            <Thumb
              seed={app.seed}
              src={app.icon}
              background={app.iconBackground}
              fit={app.iconFit}
              alt=""
              className="h-10 w-10 shrink-0 rounded-[var(--radius-sm)]"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {app.name}
              </span>
              <span className={cn("block truncate text-xs", MUTED)}>
                {app.versions}
              </span>
            </span>
            <span className="shrink-0 text-sm font-semibold tabular-nums">
              {app.size}
            </span>
          </Link>
        ),
      }))}
    />
  );
}
