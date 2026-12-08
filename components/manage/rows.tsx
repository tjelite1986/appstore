import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { MUTED, Pill, Thumb, buttonClass } from "@/components/primitives";
import TrackUpstreamButton from "@/components/track-upstream";
import type { StoreApp } from "@/lib/store";
import type { SourceCheck } from "@/lib/sources/updates";
import { plural, shortDate, type Misnamed } from "@/lib/manage-data";
import { cn, relativeTime } from "@/lib/utils";

/**
 * The list rows of the management views, moved unchanged out of the old
 * single Manage page so each view can draw the ones it owns.
 */

/** How many shared-id groups show before the rest fold behind a disclosure. */
const DUPLICATES_SHOWN = 4;

/**
 * The shared-id groups, one block per package id and one line per listing.
 *
 * The old rendering ran every listing into one wrapped sentence with its slug,
 * version and file count in brackets — twenty of those in a row were a wall.
 * Here each listing has its own line with the facts in the same columns, and
 * everything past the first few groups folds behind a native disclosure: the
 * count is in the head, the detail is there when wanted.
 */
export function DuplicateGroups({
  groups,
}: {
  groups: { packageName: string; apps: StoreApp[] }[];
}) {
  const shown = groups.slice(0, DUPLICATES_SHOWN);
  const folded = groups.slice(DUPLICATES_SHOWN);
  return (
    <div className="divide-y divide-[color:var(--border)]">
      {shown.map((group) => (
        <DuplicateGroup key={group.packageName} group={group} />
      ))}
      {folded.length > 0 && (
        <details className="group">
          <summary
            className={cn(
              "flex cursor-pointer select-none items-center justify-between gap-2 px-4 py-2.5 text-xs font-medium",
              "text-[color:var(--muted-2)] hover:bg-[var(--card-2)] [&::-webkit-details-marker]:hidden",
            )}
          >
            <span>
              <span className="group-open:hidden">
                Show {plural(folded.length, "more package id")}
              </span>
              <span className="hidden group-open:inline">Show fewer</span>
            </span>
            <ChevronDown
              size={14}
              className="transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="divide-y divide-[color:var(--border)] border-t border-[color:var(--border)]">
            {folded.map((group) => (
              <DuplicateGroup key={group.packageName} group={group} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

export function DuplicateGroup({
  group,
}: {
  group: { packageName: string; apps: StoreApp[] };
}) {
  return (
    <div className="px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <code className={cn("min-w-0 truncate text-[11px]", MUTED)}>
          {group.packageName}
        </code>
        <Pill>{plural(group.apps.length, "listing")}</Pill>
      </div>
      <ul className="mt-2 flex flex-col gap-1.5">
        {group.apps.map((app) => (
          <li key={app.slug} className="flex items-center gap-2.5">
            <Thumb
              seed={app.seed}
              src={app.icon}
              background={app.iconBackground}
              fit={app.iconFit}
              alt=""
              className="h-7 w-7 shrink-0 rounded-[var(--radius-sm)]"
            />
            <Link
              prefetch={false}
              href={`/app/${app.slug}`}
              className="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
            >
              {app.name}
            </Link>
            <span className={cn("shrink-0 text-xs tabular-nums", MUTED)}>
              {app.version === "—" || !app.version ? "no file" : app.version}
              {" · "}
              {plural(app.versions.length, "file")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The apps that are not known to be current, one row each: what the library
 * holds against what upstream calls its newest, and why it was not fetched.
 *
 * Under them, the Play apps somebody has taken off the comparison, each with
 * the button that puts it back — a decision the check honours should stay in
 * view where it was made, or the card quietly stops counting an app.
 */
export function BehindRows({
  behind,
  failed,
  untracked,
  report,
  bySlug,
  footOnly = false,
}: {
  behind: SourceCheck[];
  failed: SourceCheck[];
  untracked: StoreApp[];
  report: { at: string; checked: number; fetched: boolean } | null;
  bySlug: Map<string, StoreApp>;
  /** Draw only the untracked footer, under a list drawn elsewhere. */
  footOnly?: boolean;
}) {
  const foot =
    untracked.length > 0 ? (
      <div className="border-t border-[color:var(--border)] px-4 py-3">
        <p className={cn("text-xs", MUTED)}>
          Not compared with Play &mdash; modified builds:
        </p>
        <ul className="mt-1 flex flex-col">
          {untracked.map((app) => (
            <li key={app.slug} className="flex items-center gap-2 py-1">
              <Link
                prefetch={false}
                href={`/app/${app.slug}`}
                className="min-w-0 flex-1 truncate text-sm hover:underline"
              >
                {app.name}
              </Link>
              <span className={cn("shrink-0 text-xs tabular-nums", MUTED)}>
                holds {app.versions[0]?.version ?? "nothing"}
              </span>
              <TrackUpstreamButton slug={app.slug} name={app.name} track />
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  if (footOnly) return foot;
  if (!report) {
    return (
      <>
        <p className={cn("px-4 py-4 text-sm", MUTED)}>
          No check has run yet. The timer runs one every six hours, or ask for
          one in the Sources card above.
        </p>
        {foot}
      </>
    );
  }
  if (behind.length === 0 && failed.length === 0) {
    return (
      <>
        <p className={cn("px-4 py-4 text-sm", MUTED)}>
          Everything the check could reach is current &mdash;{" "}
          {plural(report.checked, "app")} checked {relativeTime(report.at)}
          {report.fetched ? "" : ", without fetching"}.
        </p>
        {foot}
      </>
    );
  }
  return (
    <>
      <ul className="divide-y divide-[color:var(--border)]">
        {[...behind, ...failed].map((check) => (
          <li key={check.slug}>
            <BehindRow check={check} app={bySlug.get(check.slug)} />
          </li>
        ))}
      </ul>
      {foot}
    </>
  );
}

/** One line per file whose name and manifest name different versions. */
export function MisnamedRows({ rows }: { rows: Misnamed[] }) {
  return (
    <ul className="divide-y divide-[color:var(--border)]">
      {rows.map(({ app, version, file, claimed }) => (
        <li
          key={`${app.slug}/${version}/${file}`}
          className="flex items-center gap-3 px-4 py-2.5"
        >
          <Link prefetch={false} href={`/app/${app.slug}`} className="shrink-0">
            <Thumb
              seed={app.seed}
              src={app.icon}
              background={app.iconBackground}
              fit={app.iconFit}
              alt={app.name}
              className="h-10 w-10 rounded-[var(--radius-sm)]"
            />
          </Link>
          <div className="min-w-0 flex-1">
            <Link
              prefetch={false}
              href={`/app/${app.slug}`}
              className="block truncate text-sm font-medium hover:underline"
            >
              {app.name}
            </Link>
            <span className={cn("block truncate text-xs tabular-nums", MUTED)}>
              manifest {version} · name says {claimed}
            </span>
            <code
              className={cn("block truncate text-[11px]", MUTED)}
              title={file}
            >
              {file}
            </code>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Each listing's newest file names in full, beside a way into its edit form. */
export function UnattributedRows({ apps }: { apps: StoreApp[] }) {
  return (
    <ul className="divide-y divide-[color:var(--border)]">
      {apps.map((app) => (
        <li key={app.slug} className="flex items-center gap-3 px-4 py-2.5">
          <Link prefetch={false} href={`/app/${app.slug}`} className="shrink-0">
            <Thumb
              seed={app.seed}
              src={app.icon}
              background={app.iconBackground}
              fit={app.iconFit}
              alt={app.name}
              className="h-10 w-10 rounded-[var(--radius-sm)]"
            />
          </Link>
          <div className="min-w-0 flex-1">
            <Link
              prefetch={false}
              href={`/app/${app.slug}`}
              className="block truncate text-sm font-medium hover:underline"
            >
              {app.name}
            </Link>
            {app.versions[0].files.map((f) => (
              <code
                key={f.file}
                className={cn("block select-all break-all text-[11px]", MUTED)}
              >
                {f.file}
              </code>
            ))}
          </div>
          <Link
            prefetch={false}
            href={`/app/${app.slug}`}
            className={buttonClass("secondary", "sm")}
          >
            Edit
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The newest listings, each with a way straight into its edit form. */
export function RecentRows({ apps }: { apps: StoreApp[] }) {
  return (
    <ul className="divide-y divide-[color:var(--border)]">
      {apps.map((app) => (
        <li key={app.slug} className="flex items-center gap-3 px-4 py-2.5">
          <Link prefetch={false} href={`/app/${app.slug}`} className="shrink-0">
            <Thumb
              seed={app.seed}
              src={app.icon}
              background={app.iconBackground}
              fit={app.iconFit}
              alt={app.name}
              className="h-10 w-10 rounded-[var(--radius-sm)]"
            />
          </Link>
          <Link
            prefetch={false}
            href={`/app/${app.slug}`}
            className="min-w-0 flex-1"
          >
            <span className="block truncate text-sm font-medium">
              {app.name}
            </span>
            <span className={cn("block truncate text-xs", MUTED)}>
              {[
                app.version && app.version !== "—"
                  ? app.version
                  : "no file yet",
                app.source?.kind,
                shortDate(app.added),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </Link>
          <Link
            prefetch={false}
            href={`/app/${app.slug}`}
            className={buttonClass("secondary", "sm")}
          >
            Edit
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** One app the last check could not call current. */
export function BehindRow({
  check,
  app,
}: {
  check: SourceCheck;
  app?: StoreApp;
}) {
  return (
    <div className="flex items-start gap-3 px-4 py-2.5">
      {app ? (
        <Link prefetch={false} href={`/app/${app.slug}`} className="shrink-0">
          <Thumb
            seed={app.seed}
            src={app.icon}
            background={app.iconBackground}
            fit={app.iconFit}
            alt={app.name}
            className="h-10 w-10 rounded-[var(--radius-sm)]"
          />
        </Link>
      ) : null}
      <div className="min-w-0 flex-1">
        {/* Wraps on a phone: the pill and the button would otherwise
            leave the name one letter wide. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link
            prefetch={false}
            href={`/app/${check.slug}`}
            className="min-w-[8rem] flex-1 truncate text-sm font-medium hover:underline"
          >
            {check.name}
          </Link>
          <Pill
            tone={
              check.status === "error"
                ? "danger"
                : check.refused
                  ? "warn"
                  : "accent"
            }
          >
            {check.status === "error"
              ? "check failed"
              : check.refused
                ? "refused"
                : check.status === "behind"
                  ? "newer on Play"
                  : "newer upstream"}
          </Pill>
          {check.kind === "play" && check.status !== "error" && (
            <TrackUpstreamButton
              slug={check.slug}
              name={check.name}
              track={false}
            />
          )}
        </div>
        <span className={cn("block truncate text-xs tabular-nums", MUTED)}>
          {[
            check.kind,
            `holds ${check.held ?? "nothing"}`,
            check.upstream && `upstream ${check.upstream}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {check.detail ? (
          <span
            className={cn("mt-0.5 block truncate text-xs", MUTED)}
            title={check.detail}
          >
            {check.detail}
          </span>
        ) : null}
      </div>
    </div>
  );
}
