import {
  Copy,
  Database,
  FileWarning,
  HardDrive,
  History,
  Package,
} from "lucide-react";
import Link from "next/link";
import { MUTED, Panel, Pill, Thumb } from "@/components/primitives";
import { MANAGE_CARD, ManageHeader, UsageBar } from "@/components/manage/ui";
import {
  DuplicateGroup,
  DuplicateGroups,
  MisnamedRows,
} from "@/components/manage/rows";
import FilterList from "@/components/manage/filter-list";
import PruneVersions from "@/components/prune-versions";
import { formatBytes } from "@/lib/store";
import { formatDisk, loadManage, plural } from "@/lib/manage-data";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Storage: the disk the library lives on, what takes the room, and the three
 * cards of the old page that are about files — older versions to prune,
 * package ids shared by two listings, and files whose name and manifest
 * disagree.
 */
export default async function ManageStorage() {
  const d = await loadManage();
  const bySize = d.apps
    .map((app) => ({
      app,
      bytes: app.versions.reduce(
        (n, v) =>
          n +
          v.files.reduce((m, f) => m + f.bytes, 0) +
          (v.extras ?? []).reduce((m, x) => m + x.bytes, 0),
        0,
      ),
    }))
    .filter((r) => r.bytes > 0)
    .sort((a, b) => b.bytes - a.bytes);

  return (
    <main className="flex flex-col gap-5">
      <ManageHeader
        back
        icon={Database}
        title="Storage"
        subtitle="The disk and what is on it"
      />

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Figure
          label="Free space"
          value={d.disk ? formatDisk(d.disk.free) : "—"}
        />
        <Figure
          label="Disk size"
          value={d.disk ? formatDisk(d.disk.total) : "—"}
        />
        <Figure
          label="Library"
          value={d.size}
          sub={plural(d.fileCount, "file")}
        />
        <Figure
          label="Reclaimable"
          value={d.stale && d.stale.versions > 0 ? d.stale.size : "none"}
          sub={
            d.stale && d.stale.versions > 0
              ? plural(d.stale.versions, "older version")
              : "one version each"
          }
        />
      </section>
      {d.disk ? (
        <div className={cn(MANAGE_CARD, "flex flex-col gap-2 p-4")}>
          <div className="flex items-center gap-2 text-sm">
            <HardDrive size={17} className="text-[color:var(--accent-text)]" />
            <span className="flex-1">Disk used</span>
            <span className="tabular-nums text-[color:var(--muted-2)]">
              {Math.round(((d.disk.total - d.disk.free) / d.disk.total) * 100)}{" "}
              % of {formatDisk(d.disk.total)} · the library is {d.size} of it
            </span>
          </div>
          <UsageBar used={d.disk.total - d.disk.free} total={d.disk.total} />
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-2 xl:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          {d.stale && d.stale.versions > 0 ? (
            <Panel
              id="older"
              icon={History}
              title="Older versions"
              aside={<Pill>{d.stale.size}</Pill>}
              description={
                <>
                  Every app keeps its newest version; the ones behind it are
                  deleted from the disk, not moved to{" "}
                  <code>_import/_discarded/</code>. The list is shown before
                  anything goes.
                </>
              }
            >
              <PruneVersions
                summary={`${plural(d.stale.versions, "older version")} across ${plural(d.stale.apps.length, "app")} · ${d.stale.size}`}
              />
            </Panel>
          ) : null}

          <Panel
            icon={Package}
            title="Largest apps"
            aside={<Pill>{plural(bySize.length, "app")}</Pill>}
            description="Every version and extra file an app holds, added up."
            flush
          >
            {bySize.length === 0 ? (
              <p className={cn("px-4 py-4 text-sm", MUTED)}>
                No files in the library yet.
              </p>
            ) : (
              <FilterList
                label="Search apps by name"
                placeholder="Search by app name"
                items={bySize.map(({ app, bytes }) => ({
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
                          {plural(app.versions.length, "version")}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">
                        {formatBytes(bytes)}
                      </span>
                    </Link>
                  ),
                }))}
              />
            )}
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          {d.duplicates.length > 0 ? (
            <Panel
              id="duplicates"
              icon={Copy}
              title="One package id, two listings"
              aside={
                d.toMerge.length > 0 ? (
                  <Pill tone="warn">{d.toMerge.length}</Pill>
                ) : (
                  <Pill>{plural(d.apart.length, "kept apart")}</Pill>
                )
              }
              description="Android keys on the package id, so a phone holds one of each pair. Where it is the same app twice, open either listing and fold them together — the merge panel is on the app page, under the edit form. Listings signed by different keys are two builds of one app on purpose; they are kept apart and only counted below."
              flush
            >
              <DuplicateGroups groups={d.toMerge} />
              {d.apart.length > 0 ? (
                <details className="group border-t border-[color:var(--border)]">
                  <summary
                    className={cn(
                      "flex min-h-11 cursor-pointer select-none items-center justify-between gap-2 px-4 py-2.5 text-xs font-medium",
                      "text-[color:var(--muted-2)] hover:bg-[var(--card-2)] [&::-webkit-details-marker]:hidden",
                    )}
                  >
                    <span>
                      {plural(d.apart.length, "package id")} shared by builds
                      with different signing keys
                    </span>
                    <span className="group-open:hidden">Show</span>
                    <span className="hidden group-open:inline">Hide</span>
                  </summary>
                  <div className="divide-y divide-[color:var(--border)] border-t border-[color:var(--border)]">
                    {d.apart.map((group) => (
                      <DuplicateGroup key={group.packageName} group={group} />
                    ))}
                  </div>
                </details>
              ) : null}
            </Panel>
          ) : null}

          {d.misnamed.length > 0 ? (
            <Panel
              id="misnamed"
              icon={FileWarning}
              title="Name and version disagree"
              aside={<Pill tone="warn">{d.misnamed.length}</Pill>}
              description="The file name claims one version, the APK's manifest another. The store and the phone both go by the manifest, so the build is ranked by that number. Rename the file to match, or replace it if the newer build was what you wanted."
              flush
            >
              <MisnamedRows rows={d.misnamed} />
            </Panel>
          ) : null}
        </div>
      </div>
    </main>
  );
}

function Figure({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className={cn(MANAGE_CARD, "min-w-0 px-4 py-3.5")}>
      <p className="truncate text-sm text-[color:var(--muted-2)]">{label}</p>
      <p className="mt-0.5 truncate text-2xl font-bold tabular-nums">{value}</p>
      {sub ? <p className={cn("truncate text-xs", MUTED)}>{sub}</p> : null}
    </div>
  );
}
