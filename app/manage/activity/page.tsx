import Link from "next/link";
import {
  Clock,
  PackagePlus,
  RefreshCw,
  Send,
  Upload,
  UserPen,
} from "lucide-react";
import { MUTED, Panel, Pill } from "@/components/primitives";
import { ManageHeader } from "@/components/manage/ui";
import { UnattributedRows } from "@/components/manage/rows";
import FilterList from "@/components/manage/filter-list";
import { loadManage, plural, shortDate } from "@/lib/manage-data";
import { cn, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** How far back the timeline reaches, in events. */
const EVENTS_SHOWN = 150;

type Event = {
  key: string;
  at: string;
  kind: "added" | "version" | "check" | "telegram";
  title: string;
  detail: string;
  href?: string;
};

const ICONS = {
  added: PackagePlus,
  version: Upload,
  check: RefreshCw,
  telegram: Send,
};

/**
 * Activity: what happened, from the timestamps the store actually keeps.
 *
 * That is: when each listing and each version arrived (file times), when the
 * last source check finished, and when the Telegram feed last ran. The store
 * keeps no log of prunes, removals or discards and no history of earlier
 * checks, so those are not on the timeline — an event that is not recorded is
 * not reconstructed. Under it, the "No modder yet" card of the old page.
 */
export default async function ManageActivity() {
  const d = await loadManage();
  const events: Event[] = [];
  for (const app of d.apps) {
    if (app.added)
      events.push({
        key: `a:${app.slug}`,
        at: app.added,
        kind: "added",
        title: app.name,
        detail: "Listing added",
        href: `/app/${app.slug}`,
      });
    // The oldest version arrived with the listing; every later one is news.
    for (const v of app.versions.slice(0, -1)) {
      if (!v.added) continue;
      events.push({
        key: `v:${app.slug}:${v.version}`,
        at: v.added,
        kind: "version",
        title: app.name,
        detail: `Version ${v.version}`,
        href: `/app/${app.slug}`,
      });
    }
  }
  if (d.report)
    events.push({
      key: "check",
      at: d.report.at,
      kind: "check",
      title: d.report.fetched ? "Source check and fetch" : "Source check",
      detail: `${plural(d.report.checked, "app")} checked · ${d.report.errors} failed`,
      href: "/manage/updates",
    });
  if (d.telegram.finishedAt)
    events.push({
      key: "telegram",
      at: d.telegram.finishedAt,
      kind: "telegram",
      title: "Telegram feed run",
      detail: d.telegram.error
        ? "Ended with an error"
        : `${plural(d.telegram.downloaded, "file")} downloaded`,
      href: "/manage/sources#telegram",
    });
  const timeline = events
    .filter((e) => !Number.isNaN(new Date(e.at).getTime()))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, EVENTS_SHOWN);

  return (
    <main className="flex flex-col gap-5">
      <ManageHeader
        back
        icon={Clock}
        title="Activity"
        subtitle="What arrived and what ran, newest first"
      />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] xl:items-start">
        <Panel
          icon={Clock}
          title="Timeline"
          aside={<Pill>{timeline.length}</Pill>}
          description={`The latest ${EVENTS_SHOWN} events. Prunes, removals and discards keep no log, so they are not listed.`}
          flush
        >
          {timeline.length === 0 ? (
            <p className={cn("px-4 py-4 text-sm", MUTED)}>
              Nothing has happened yet.
            </p>
          ) : (
            <FilterList
              label="Search activity"
              placeholder="Search by app or event"
              filters={[
                { value: "added", label: "Added" },
                { value: "version", label: "New versions" },
                { value: "check", label: "Checks" },
                { value: "telegram", label: "Telegram" },
              ].filter((f) => timeline.some((e) => e.kind === f.value))}
              items={timeline.map((e) => {
                const Icon = ICONS[e.kind];
                const body = (
                  <>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--pill)] text-[color:var(--accent-text)]">
                      <Icon size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {e.title}
                      </span>
                      <span className={cn("block truncate text-xs", MUTED)}>
                        {e.detail}
                      </span>
                    </span>
                    <time
                      dateTime={e.at}
                      title={e.at}
                      className="shrink-0 text-xs tabular-nums text-[color:var(--muted-2)]"
                    >
                      {ageLabel(e.at)}
                    </time>
                  </>
                );
                const cls = "flex min-h-14 items-center gap-3 px-4 py-2";
                return {
                  key: e.key,
                  text: `${e.title} ${e.detail}`,
                  tags: [e.kind],
                  node: e.href ? (
                    <Link
                      href={e.href}
                      className={cn(
                        cls,
                        "transition-colors hover:bg-[var(--card-2)]",
                      )}
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className={cls}>{body}</div>
                  ),
                };
              })}
            />
          )}
        </Panel>

        {d.unattributed.length > 0 ? (
          <Panel
            id="modders"
            icon={UserPen}
            title="No modder yet"
            aside={<Pill>{d.unattributed.length}</Pill>}
            description="Listings with a build but no modder. The newest file names are shown in full — the modder or the site it came from is usually the last part. Add it under Modder in the app's edit form."
            flush
          >
            <details className="group">
              <summary
                className={cn(
                  "flex min-h-11 cursor-pointer select-none items-center justify-between gap-2 px-4 py-2.5 text-xs font-medium",
                  "text-[color:var(--muted-2)] hover:bg-[var(--card-2)] [&::-webkit-details-marker]:hidden",
                )}
              >
                <span>
                  {plural(d.unattributed.length, "listing")} to attribute
                </span>
                <span className="group-open:hidden">Show</span>
                <span className="hidden group-open:inline">Hide</span>
              </summary>
              <div className="border-t border-[color:var(--border)]">
                <UnattributedRows apps={d.unattributed} />
              </div>
            </details>
          </Panel>
        ) : null}
      </div>
    </main>
  );
}

/** Recent events by age, older ones by date. */
function ageLabel(iso: string): string {
  const days = (Date.now() - new Date(iso).getTime()) / 86_400_000;
  return days < 7 ? relativeTime(iso) : shortDate(iso);
}
