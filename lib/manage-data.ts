import { cache } from "react";
import { statfs } from "node:fs/promises";
import { STORE_ROOT } from "@/lib/storage";
import {
  formatBytes,
  getCatalog,
  pendingImports,
  withoutAdults,
  type StoreApp,
} from "@/lib/store";
import { duplicatePackages } from "@/lib/merge";
import { filenameVersionConflict } from "@/lib/import";
import { planPrune } from "@/lib/prune";
import { currentUser } from "@/lib/current-user";
import { adultsAllowed } from "@/lib/user-state";
import {
  lastSourceReport,
  restrictReport,
  type SourceCheck,
  type SourceReport,
} from "@/lib/sources/updates";
import { readState, telegramConfigured } from "@/lib/telegram";
import { APP_CATEGORIES, GAME_CATEGORIES } from "@/lib/categories";
import type { NavBadges } from "@/components/manage/nav";

/**
 * Everything the management views count, computed once per request.
 *
 * The dashboard is split over several routes and a shared layout, and every
 * one of them shows some of the same numbers (the sidebar badges, the
 * overview tiles, the list behind each). Deriving them in one place is what
 * keeps a badge and the list it points at agreeing: the same gated app list,
 * the same admin-only report, the same cut of untracked apps. `cache()` makes
 * the layout and the page share one computation within a request.
 *
 * Nothing here is stored or invented: every figure is read off the catalog,
 * the saved source report, the Telegram state file or the file system.
 */

export type Misnamed = {
  app: StoreApp;
  version: string;
  file: string;
  claimed: string;
};

export type DiskSpace = {
  /** Bytes free to this process on the store's file system. */
  free: number;
  total: number;
};

export type TelegramSummary = {
  configured: boolean;
  running: boolean;
  startedAt?: string;
  finishedAt?: string;
  downloaded: number;
  error?: string;
  /** Admins only: the run's own log lines. */
  log: string[];
};

export type ManageData = Awaited<ReturnType<typeof computeManageData>>;

async function diskSpace(): Promise<DiskSpace | null> {
  try {
    const s = await statfs(STORE_ROOT);
    return { free: s.bavail * s.bsize, total: s.blocks * s.bsize };
  } catch {
    // A store root that cannot be stat'ed shows no figure rather than a
    // made-up one.
    return null;
  }
}

async function computeManageData() {
  const [
    { apps: all, placeholder, collections },
    waiting,
    lastReport,
    disk,
    user,
  ] = await Promise.all([
    getCatalog(),
    pendingImports(),
    lastSourceReport(),
    diskSpace(),
    currentUser(),
  ]);
  // Manage is reachable by anyone — only its write actions ask who you are —
  // so the 18+ gate applies to every list here as well. An admin who needs to
  // work on that shelf opens the gate in Settings like everybody else.
  const apps = adultsAllowed(user?.id ?? null) ? all : withoutAdults(all);
  const admin = user?.role === "admin";

  // Two listings for one package id. Same key or no key yet: the same app
  // twice, to fold together. Different keys: two builds of one app on purpose,
  // listed but not offered a merge.
  const duplicates = placeholder ? [] : duplicatePackages(apps);
  const toMerge = duplicates.filter((g) => g.mergeable);
  const apart = duplicates.filter((g) => !g.mergeable);

  // Counted off the same gated list, so the number on the button and the list
  // behind it — read through the route with the same gate — agree.
  const stale = placeholder ? null : planPrune(apps);

  // Files whose release name claims another version than the manifest the
  // folder is named after; derived on read, so a rename clears the row.
  const misnamed: Misnamed[] = placeholder
    ? []
    : apps.flatMap((app) =>
        app.versions.flatMap((v) =>
          v.files.flatMap((f) => {
            const claimed = filenameVersionConflict(f.file, v.version);
            return claimed
              ? [{ app, version: v.version, file: f.file, claimed }]
              : [];
          }),
        ),
      );

  // Listings that hold a build but name no modder.
  const unattributed = placeholder
    ? []
    : apps.filter((a) => !a.modder && a.versions.length > 0);

  const files = apps.flatMap((a) => a.versions.flatMap((v) => v.files));
  const bytes = files.reduce((sum, f) => sum + f.bytes, 0);
  const versionCount = apps.reduce((n, a) => n + a.versions.length, 0);
  const counts = {
    github: apps.filter((a) => a.source?.kind === "github").length,
    fdroid: apps.filter((a) => a.source?.kind === "fdroid").length,
    play: apps.filter((a) => a.source?.kind === "play").length,
  };
  const linked = counts.github + counts.fdroid + counts.play;

  // The saved check, cut to the same gated list and with apps marked
  // `untracked` since it was written taken out. Admins only: the report
  // carries error messages from upstream calls.
  const report: SourceReport | null =
    admin && lastReport && !placeholder
      ? restrictReport(
          lastReport,
          new Set(apps.filter((a) => !a.source?.untracked).map((a) => a.slug)),
        )
      : null;
  const behind: SourceCheck[] = report
    ? report.apps.filter(
        (a) => a.status === "available" || a.status === "behind",
      )
    : [];
  const failed: SourceCheck[] = report
    ? report.apps.filter((a) => a.status === "error")
    : [];
  const untracked = admin ? apps.filter((a) => a.source?.untracked) : [];

  // The Telegram feed is a source too, but not per app: its state file says
  // when it last ran and whether that run failed. The log is admin-only for
  // the same reason as the report.
  let telegram: TelegramSummary = {
    configured: telegramConfigured(),
    running: false,
    downloaded: 0,
    log: [],
  };
  try {
    const run = (await readState()).run;
    telegram = {
      ...telegram,
      running: run.running,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
      downloaded: run.downloaded,
      error: admin ? run.error : run.error ? "failed" : undefined,
      log: admin ? run.log : [],
    };
  } catch {
    // No state file yet: the feed has never run.
  }

  // Counted off the gated list, so an admin with the gate shut sees how many
  // of the apps they can see are in each.
  const collectionRows = collections.map((c) => ({
    ...c,
    count: apps.filter((a) => a.collections.includes(c.slug)).length,
  }));

  return {
    user,
    admin,
    placeholder,
    apps,
    collections,
    collectionRows,
    waiting,
    duplicates,
    toMerge,
    apart,
    stale,
    misnamed,
    unattributed,
    fileCount: files.length,
    versionCount,
    bytes,
    size: formatBytes(bytes),
    disk,
    counts,
    linked,
    report,
    behind,
    failed,
    untracked,
    telegram,
  };
}

export const loadManage = cache(computeManageData);

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** "2026-10-18T…" → "18 Oct" — close enough for a list of what came last. */
export function shortDate(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** Like `formatBytes`, but a disk can pass a terabyte. */
export function formatDisk(bytes: number): string {
  const gb = bytes / 1024 ** 3;
  return gb >= 1024 ? `${(gb / 1024).toFixed(2)} TB` : formatBytes(bytes);
}

/**
 * The counts beside the views in the sidebar, the tab strip and the phone's
 * library rows — one function so all three agree with the overview tiles.
 */
export function navBadges(d: ManageData): NavBadges {
  const inUse = new Set(d.apps.map((a) => a.category));
  const builtIn = [...APP_CATEGORIES, ...GAME_CATEGORIES].filter((c) =>
    inUse.has(c),
  ).length;
  return {
    add: { value: d.waiting },
    updates: { value: d.behind.length, warn: true },
    categories: { value: builtIn + d.collections.length },
    sources: { value: d.linked },
  };
}
