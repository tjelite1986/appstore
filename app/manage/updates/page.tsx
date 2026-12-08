import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { MUTED, Panel, Pill } from "@/components/primitives";
import { ManageHeader } from "@/components/manage/ui";
import { BehindRow, BehindRows } from "@/components/manage/rows";
import FilterList from "@/components/manage/filter-list";
import { loadManage, plural } from "@/lib/manage-data";
import { cn, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

const FILTERS = [
  { value: "available", label: "Newer upstream" },
  { value: "behind", label: "Newer on Play" },
  { value: "refused", label: "Refused" },
  { value: "error", label: "Check failed" },
];

/**
 * Updates: the apps the last source check could not call current, as the
 * "Behind upstream" card of the old page drew them, with a search box and a
 * filter per reason once the list is long enough to need one.
 */
export default async function ManageUpdates({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const d = await loadManage();
  const { filter } = await searchParams;
  const bySlug = new Map(d.apps.map((a) => [a.slug, a]));
  const rows = [...d.behind, ...d.failed];
  const checkable = d.linked > 0;

  return (
    <main className="flex flex-col gap-5">
      <ManageHeader
        back
        icon={RefreshCw}
        title="Updates"
        subtitle={
          d.report
            ? `Last check ${relativeTime(d.report.at)} · ${plural(d.report.checked, "app")}`
            : "What upstream has that the library does not"
        }
      />
      {!d.admin ? (
        <Panel icon={RefreshCw} title="Behind upstream">
          <p className={cn("text-sm", MUTED)}>
            The update check and its results are for admins. Sign in with an
            admin account to see them.
          </p>
        </Panel>
      ) : !checkable ? (
        <Panel icon={RefreshCw} title="Behind upstream">
          <p className={cn("text-sm", MUTED)}>
            No app is linked to GitHub, F-Droid or Play, so there is nothing to
            compare. Add one under Add apps &amp; Import.
          </p>
        </Panel>
      ) : (
        <Panel
          id="behind"
          icon={RefreshCw}
          title="Behind upstream"
          aside={
            !d.report ? null : rows.length > 0 ? (
              <Pill tone="warn">{rows.length}</Pill>
            ) : (
              <Pill tone="ok">all current</Pill>
            )
          }
          description={
            <>
              Apps the last check could not call current: upstream has a release
              the library does not hold, or did not answer. GitHub and F-Droid
              releases are fetched by the timer every six hours, so what stays
              here from them is a release the importer refused — decide it in
              the review queue — or an address to fix. A Play app stays until a
              newer build arrives from elsewhere; a modified build can be taken
              off the comparison.{" "}
              <Link
                href="/manage/sources"
                className="text-[color:var(--accent-text)] underline"
              >
                Run a check now
              </Link>
              .
            </>
          }
          flush
        >
          {rows.length > 6 ? (
            <>
              <FilterList
                label="Search apps behind upstream"
                placeholder="Search by app name or version"
                filters={FILTERS}
                initialTag={
                  FILTERS.some((f) => f.value === filter) ? filter : undefined
                }
                empty="No app matches."
                items={rows.map((check) => ({
                  key: check.slug,
                  text: [
                    check.name,
                    check.slug,
                    check.kind,
                    check.held,
                    check.upstream,
                  ]
                    .filter(Boolean)
                    .join(" "),
                  tags: [check.status, ...(check.refused ? ["refused"] : [])],
                  node: (
                    <BehindRow check={check} app={bySlug.get(check.slug)} />
                  ),
                }))}
              />
              {/* The untracked Play apps and their "Track again" buttons. */}
              <BehindRows
                behind={[]}
                failed={[]}
                untracked={d.untracked}
                report={null}
                bySlug={bySlug}
                footOnly
              />
            </>
          ) : (
            <BehindRows
              behind={d.behind}
              failed={d.failed}
              untracked={d.untracked}
              report={d.report}
              bySlug={bySlug}
            />
          )}
        </Panel>
      )}
    </main>
  );
}
