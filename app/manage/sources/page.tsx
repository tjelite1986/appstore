import Link from "next/link";
import { Link2, Rss, Send } from "lucide-react";
import {
  MUTED,
  Panel,
  Pill,
  Thumb,
  type PillTone,
} from "@/components/primitives";
import { ManageHeader } from "@/components/manage/ui";
import SourcesPanel from "@/components/sources-panel";
import FilterList from "@/components/manage/filter-list";
import { loadManage, plural, type ManageData } from "@/lib/manage-data";
import type { SourceCheck } from "@/lib/sources/updates";
import { cn, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

const KIND_LABEL = {
  github: "GitHub",
  fdroid: "F-Droid",
  play: "Google Play",
} as const;

/**
 * Sources: the check-and-fetch card from the old page, the Telegram feed's
 * last run, and — new — every linked app in one searchable list, filtered by
 * source, with what the last check said about it.
 */
export default async function ManageSources() {
  const d = await loadManage();
  const checks = new Map<string, SourceCheck>(
    (d.report?.apps ?? []).map((c) => [c.slug, c]),
  );
  const linked = d.apps.filter((a) => a.source);

  return (
    <main className="flex flex-col gap-5">
      <ManageHeader
        back
        icon={Rss}
        title="Sources"
        subtitle={`${plural(d.linked, "app")} linked to GitHub, F-Droid or Play`}
      />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel
            id="check"
            icon={Rss}
            title="Check and fetch"
            description="Where the listings came from, and whether upstream has moved on. A check is a few API calls; fetching downloads every new release."
          >
            <SourcesPanel counts={d.counts} initialReport={d.report} />
          </Panel>
          <TelegramPanel d={d} />
        </div>
        <Panel
          icon={Link2}
          title="Linked apps"
          aside={<Pill>{linked.length}</Pill>}
          description="Every listing with a source address, and its state in the last check."
          flush
        >
          {linked.length === 0 ? (
            <p className={cn("px-4 py-4 text-sm", MUTED)}>
              No app is linked to a source yet.
            </p>
          ) : (
            <FilterList
              label="Search linked apps"
              placeholder="Search by app name or package"
              filters={[
                { value: "github", label: "GitHub" },
                { value: "fdroid", label: "F-Droid" },
                { value: "play", label: "Play" },
                ...(d.untracked.length > 0
                  ? [{ value: "untracked", label: "Not compared" }]
                  : []),
              ]}
              items={linked.map((app) => {
                const kind = app.source!.kind;
                const check = checks.get(app.slug);
                const state = checkState(
                  check,
                  !!app.source?.untracked,
                  !!d.report,
                );
                return {
                  key: app.slug,
                  text: `${app.name} ${app.slug} ${app.packageName ?? ""}`,
                  tags: [kind, ...(app.source?.untracked ? ["untracked"] : [])],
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
                        <span
                          className={cn(
                            "block truncate text-xs tabular-nums",
                            MUTED,
                          )}
                        >
                          {[
                            KIND_LABEL[kind],
                            app.versions[0]?.version ?? "no file",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      {state ? (
                        <Pill tone={state.tone}>{state.text}</Pill>
                      ) : null}
                    </Link>
                  ),
                };
              })}
            />
          )}
        </Panel>
      </div>
    </main>
  );
}

function checkState(
  check: SourceCheck | undefined,
  untracked: boolean,
  haveReport: boolean,
): { tone: PillTone; text: string } | null {
  if (untracked) return { tone: "neutral", text: "not compared" };
  if (!haveReport || !check) return null;
  switch (check.status) {
    case "error":
      return { tone: "danger", text: "check failed" };
    case "available":
      return check.refused
        ? { tone: "warn", text: "refused" }
        : { tone: "accent", text: "newer upstream" };
    case "behind":
      return { tone: "accent", text: "newer on Play" };
    default:
      return { tone: "ok", text: "current" };
  }
}

/** The Telegram feed's last run. Syncing it is on Add apps & Import. */
function TelegramPanel({ d }: { d: ManageData }) {
  const t = d.telegram;
  const status: { tone: PillTone; text: string } = t.running
    ? { tone: "accent", text: "running" }
    : t.error
      ? { tone: "danger", text: "failed" }
      : t.finishedAt
        ? { tone: "ok", text: "ran" }
        : !t.configured
          ? { tone: "neutral", text: "not set up" }
          : { tone: "neutral", text: "never ran" };
  return (
    <Panel
      id="telegram"
      icon={Send}
      title="Telegram feed"
      aside={<Pill tone={status.tone}>{status.text}</Pill>}
      description={
        <>
          Files and links posted to the channel arrive in the import folder.{" "}
          <Link
            href="/manage/add#telegram"
            className="text-[color:var(--accent-text)] underline"
          >
            Sync and review it under Add apps &amp; Import
          </Link>
          .
        </>
      }
    >
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
        <dt className={MUTED}>Last run</dt>
        <dd className="truncate text-right tabular-nums">
          {t.finishedAt
            ? relativeTime(t.finishedAt)
            : t.startedAt
              ? "started, not finished"
              : "—"}
        </dd>
        <dt className={MUTED}>Downloaded</dt>
        <dd className="text-right tabular-nums">
          {plural(t.downloaded, "file")}
        </dd>
        {t.error ? (
          <>
            <dt className={MUTED}>Error</dt>
            <dd
              className="truncate text-right text-[color:var(--danger)]"
              title={t.error}
            >
              {t.error}
            </dd>
          </>
        ) : null}
      </dl>
    </Panel>
  );
}
