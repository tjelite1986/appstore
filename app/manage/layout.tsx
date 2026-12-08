import { formatBytes } from "@/lib/store";
import { formatDisk, loadManage, navBadges } from "@/lib/manage-data";
import { ManageSidebar, ManageTabs } from "@/components/manage/nav";
import {
  MANAGE_CARD,
  MANAGE_SCOPE_VARS,
  UsageBar,
} from "@/components/manage/ui";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * The frame every management view sits in.
 *
 * Wide display (lg, from a landscape tablet up): a permanent sidebar with the
 * views and a few figures, the view beside it. Portrait tablet (md): the
 * views as a wrapping tab strip above the content. Phone: no menu of its own —
 * the overview lists the views and every sub-view has a way back. The store's
 * bottom bar (Home, Games, Apps, Menu) stays as it is on every size.
 *
 * The blue and violet wash is two static radial gradients on a fixed layer:
 * no animation, no image, nothing repainting on scroll.
 */
export default async function ManageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const d = await loadManage();
  const badges = navBadges(d);

  return (
    <div style={MANAGE_SCOPE_VARS} className="manage-scope relative">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0"
        // Above body::before (also z -1, earlier in the tree), below content.
        style={{
          zIndex: -1,
          background:
            "radial-gradient(60rem 30rem at 85% -5%, rgba(110, 80, 255, 0.22), transparent 70%)," +
            "radial-gradient(50rem 28rem at 0% 0%, rgba(40, 90, 255, 0.14), transparent 70%)," +
            "#05060c",
        }}
      />
      <div className="mx-auto flex w-full max-w-[110rem] gap-6 px-[var(--pad)] pb-[calc(var(--nav-h)+var(--gap)+env(safe-area-inset-bottom))] pt-3 lg:gap-8 lg:px-6">
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] flex max-h-[calc(100dvh-4rem-var(--nav-h))] flex-col gap-6 overflow-y-auto pb-4">
            <ManageSidebar badges={badges} />
            <QuickInfo
              free={d.disk?.free}
              total={d.disk?.total}
              onDisk={d.bytes}
              apps={d.apps.length}
            />
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <div className="hidden md:block lg:hidden">
            <ManageTabs badges={badges} />
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

/** A few figures under the sidebar: the disk, and the size of the library. */
function QuickInfo({
  free,
  total,
  onDisk,
  apps,
}: {
  free?: number;
  total?: number;
  onDisk: number;
  apps: number;
}) {
  const known = free !== undefined && total !== undefined && total > 0;
  return (
    <section className={cn(MANAGE_CARD, "flex flex-col gap-3 p-4")}>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--muted)]">
        Quick info
      </p>
      {known ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="text-[color:var(--muted-2)]">Free space</span>
            <span className="font-semibold tabular-nums">
              {formatDisk(free)}
            </span>
          </div>
          <UsageBar used={total - free} total={total} />
          <p className="text-right text-xs tabular-nums text-[color:var(--muted)]">
            {Math.round(((total - free) / total) * 100)} % of{" "}
            {formatDisk(total)} used
          </p>
        </div>
      ) : null}
      <div className="flex items-baseline justify-between gap-2 border-t border-[color:var(--border)] pt-3 text-sm">
        <span className="text-[color:var(--muted-2)]">Library on disk</span>
        <span className="font-semibold tabular-nums">
          {formatBytes(onDisk)}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-[color:var(--muted-2)]">Apps</span>
        <span className="font-semibold tabular-nums">{apps}</span>
      </div>
    </section>
  );
}
