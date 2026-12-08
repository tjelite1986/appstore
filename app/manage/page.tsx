import Link from "next/link";
import {
  AlertTriangle,
  Copy,
  Database,
  Download,
  FileWarning,
  FolderInput,
  History,
  Layers,
  ListChecks,
  Plus,
  RefreshCw,
  Rss,
  Send,
  GitBranch,
  Package,
  Play,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { MUTED, Panel, Pill, type PillTone } from "@/components/primitives";
import {
  ActionTile,
  AttentionRow,
  ManageHeader,
  StatCard,
} from "@/components/manage/ui";
import { ManageLibraryRows } from "@/components/manage/nav";
import { RecentRows } from "@/components/manage/rows";
import LegacyHash from "@/components/manage/legacy-hash";
import {
  formatDisk,
  loadManage,
  navBadges,
  plural,
  type ManageData,
} from "@/lib/manage-data";
import { cn, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Manage — the overview.
 *
 * It opens on four numbers (the library, the disk, what is behind upstream,
 * what is linked to a source), then what can be done and what needs a look.
 * The work itself lives in the sub-views; every tile and row here leads to
 * the one that explains it. On a phone the same page is a compact control
 * panel: the numbers, the two most-used actions, what needs attention, and a
 * row per view.
 *
 * Every figure comes from `loadManage()` — the catalog, the saved source
 * report, the Telegram state and the file system. Nothing here is a
 * placeholder or a constant.
 */
export default async function ManageOverview() {
  const d = await loadManage();
  const badges = navBadges(d);
  const recent = d.placeholder
    ? []
    : [...d.apps]
        .sort((a, b) => (b.added ?? "").localeCompare(a.added ?? ""))
        .slice(0, 5);

  return (
    <main className="flex flex-col gap-5">
      <LegacyHash />
      <ManageHeader
        title="Manage Store"
        subtitle={
          d.placeholder
            ? "The library is empty — showing the placeholder catalog"
            : "Your library at a glance"
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Apps"
          value={d.apps.length}
          sub={d.placeholder ? "placeholder" : "In your library"}
          icon={Layers}
          href="/manage/categories"
        />
        <StatCard
          label="Storage"
          value={d.disk ? formatDisk(d.disk.free) : d.size}
          sub={d.disk ? "Available space" : "Library on disk"}
          icon={Database}
          href="/manage/storage"
        />
        <StatCard
          label="Updates"
          value={d.report ? d.behind.length : "—"}
          sub={
            d.report
              ? d.behind.length > 0
                ? "Apps behind"
                : `Checked ${relativeTime(d.report.at)}`
              : d.admin
                ? "No check yet"
                : "Admins only"
          }
          icon={RefreshCw}
          tone={d.behind.length > 0 ? "warn" : "neutral"}
          href="/manage/updates"
        />
        <StatCard
          label="Sources"
          value={d.linked}
          sub="Apps with a source"
          icon={Rss}
          href="/manage/sources"
        />
      </div>

      {/* Phone and portrait tablet: the two actions used most, as buttons. */}
      <div className="grid grid-cols-2 gap-3 xl:hidden">
        <Link
          href="/manage/add"
          className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#3d6bff] to-[#5b4dff] text-[17px] font-semibold text-white shadow-[0_6px_24px_rgba(80,90,255,0.3)]"
        >
          <Plus size={22} />
          Add app
        </Link>
        <Link
          href="/manage/sources"
          className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-[color:var(--border)] bg-[var(--card)] text-[17px] font-semibold"
        >
          <RefreshCw size={20} className="text-[color:var(--accent-text)]" />
          Sync
        </Link>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] xl:items-start">
        <div className="hidden min-w-0 xl:block">
          <Panel
            icon={ListChecks}
            title="Quick actions"
            description="Common tasks for keeping the store up to date."
          >
            <div className="grid grid-cols-2 gap-3 2xl:grid-cols-4">
              <ActionTile
                href="/manage/add"
                icon={Plus}
                title="Add app"
                sub="Search and add new apps"
                primary
              />
              <ActionTile
                href="/manage/sources"
                icon={RefreshCw}
                title="Sync sources"
                sub="Check every source for updates"
              />
              <ActionTile
                href="/manage/add#import"
                icon={Download}
                title="Import"
                sub="Scan the import folder"
              />
              <ActionTile
                href="/manage/add#review"
                icon={ListChecks}
                title="Review queue"
                sub="Decide on files waiting"
              />
            </div>
          </Panel>
        </div>
        <NeedsAttention d={d} />
      </div>

      {/* Phone: one row per view (a tablet has the tab strip). */}
      <section className="flex flex-col gap-3 md:hidden">
        <h2 className="px-1 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--muted-2)]">
          Manage library
        </h2>
        <ManageLibraryRows badges={badges} />
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] xl:items-start">
        <SourceStatus d={d} />
        {recent.length > 0 ? (
          <Panel
            icon={Layers}
            title="Recently added"
            aside={
              <Link href="/manage/activity" className={cn("text-xs", MUTED)}>
                All activity &rarr;
              </Link>
            }
            description="The last listings to arrive, newest first."
            flush
          >
            <RecentRows apps={recent} />
          </Panel>
        ) : null}
      </div>
    </main>
  );
}

/**
 * What needs a look, derived from the same data as the sub-views. Only lines
 * with something in them are drawn; with nothing to do the card says so.
 */
function NeedsAttention({ d }: { d: ManageData }) {
  const rows: {
    href: string;
    icon: LucideIcon;
    title: string;
    sub: string;
    tone?: "neutral" | "warn" | "danger";
  }[] = [];
  if (d.behind.length > 0)
    rows.push({
      href: "/manage/updates",
      icon: RefreshCw,
      title: `${plural(d.behind.length, "app")} behind`,
      sub: "Upstream has a newer release.",
      tone: "warn",
    });
  if (d.failed.length > 0)
    rows.push({
      href: "/manage/updates?filter=error",
      icon: AlertTriangle,
      title: `${plural(d.failed.length, "check")} failed`,
      sub: "The source did not answer the last check.",
      tone: "danger",
    });
  if (d.telegram.error)
    rows.push({
      href: "/manage/add#telegram",
      icon: Send,
      title: "Telegram feed failed",
      sub: "The last run of the feed ended with an error.",
      tone: "danger",
    });
  if (d.waiting > 0)
    rows.push({
      href: "/manage/add#import",
      icon: FolderInput,
      title: `${plural(d.waiting, "file")} in the import folder`,
      sub: "Waiting to be scanned or reviewed.",
    });
  if (d.toMerge.length > 0)
    rows.push({
      href: "/manage/storage#duplicates",
      icon: Copy,
      title: `${plural(d.toMerge.length, "shared id")} to merge`,
      sub: "One package id, two listings of the same app.",
    });
  if (d.misnamed.length > 0)
    rows.push({
      href: "/manage/storage#misnamed",
      icon: FileWarning,
      title: `${plural(d.misnamed.length, "file")} misnamed`,
      sub: "The file name and the manifest disagree on the version.",
    });
  if (d.stale && d.stale.versions > 0)
    rows.push({
      href: "/manage/storage#older",
      icon: History,
      title: `${d.stale.size} reclaimable`,
      sub: `${plural(d.stale.versions, "older version")} could be removed.`,
    });

  return (
    <Panel
      icon={AlertTriangle}
      title="Needs attention"
      description={
        rows.length > 0
          ? "Items that need your attention."
          : d.admin
            ? "Nothing needs a look right now."
            : "Sign in as an admin to see update checks."
      }
      flush
    >
      {rows.length > 0 ? (
        <ul className="divide-y divide-[color:var(--border)] border-t border-[color:var(--border)]">
          {rows.map((r) => (
            <AttentionRow key={r.title} {...r} />
          ))}
        </ul>
      ) : (
        <div className="h-2" />
      )}
    </Panel>
  );
}

type SourceLine = {
  key: string;
  label: string;
  Icon: LucideIcon;
  status: { tone: PillTone; text: string };
  when: string;
  href: string;
};

/**
 * One row per source: how many apps it backs, what the last check or run
 * said, and when. "Checked" is the honest word — the store records when it
 * last asked, not a standing sync state.
 */
function SourceStatus({ d }: { d: ManageData }) {
  const at = d.report ? relativeTime(d.report.at) : "—";
  const failedBy = (kind: string) =>
    d.failed.filter((c) => c.kind === kind).length;
  const linkedLine = (
    key: "github" | "fdroid" | "play",
    label: string,
    Icon: LucideIcon,
  ): SourceLine => {
    const n = d.counts[key];
    const failed = failedBy(key);
    return {
      key,
      label,
      Icon,
      href: "/manage/sources",
      when: n > 0 ? at : "—",
      status:
        n === 0
          ? { tone: "neutral", text: "Not used" }
          : !d.report
            ? { tone: "neutral", text: `${n} apps` }
            : failed > 0
              ? { tone: "danger", text: `${failed} failed` }
              : { tone: "ok", text: `${n} checked` },
    };
  };
  const t = d.telegram;
  const lines: SourceLine[] = [
    {
      key: "telegram",
      label: "Telegram feed",
      Icon: Send,
      href: "/manage/add#telegram",
      when: t.finishedAt ? relativeTime(t.finishedAt) : "—",
      // The run's own record first: a feed that ran is described by that run
      // even where this process lacks the settings to start another.
      status: t.running
        ? { tone: "accent", text: "Running" }
        : t.error
          ? { tone: "danger", text: "Failed" }
          : t.finishedAt
            ? { tone: "ok", text: "Ran" }
            : !t.configured
              ? { tone: "neutral", text: "Not set up" }
              : { tone: "neutral", text: "Never ran" },
    },
    linkedLine("github", "GitHub releases", GitBranch),
    linkedLine("fdroid", "F-Droid", Package),
    linkedLine("play", "Google Play", Play),
  ];

  return (
    <Panel
      icon={Rss}
      title="Source status"
      description={
        d.admin
          ? "The last check or run per source."
          : "Linked apps per source. Check results are for admins."
      }
      flush
    >
      <ul className="divide-y divide-[color:var(--border)] border-t border-[color:var(--border)]">
        {lines.map(({ key, label, Icon, status, when, href }) => (
          <li key={key}>
            <Link
              href={href}
              className="grid min-h-14 grid-cols-[1.5rem_minmax(0,1fr)_auto_1.25rem] items-center gap-x-3 px-4 py-2.5 transition-colors hover:bg-[var(--card-2)] sm:grid-cols-[1.5rem_minmax(0,1fr)_auto_6.5rem_1.25rem]"
            >
              <Icon size={20} className="text-[color:var(--accent-text)]" />
              <span className="truncate text-[15px] font-semibold">
                {label}
              </span>
              <Pill tone={status.tone}>{status.text}</Pill>
              <span className="hidden truncate text-right text-xs tabular-nums text-[color:var(--muted-2)] sm:block">
                {when}
              </span>
              <ChevronRight size={18} className="text-[color:var(--muted)]" />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
