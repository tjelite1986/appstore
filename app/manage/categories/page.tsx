import Link from "next/link";
import {
  ChevronRight,
  Gamepad2,
  Layers,
  LayoutGrid,
  LibraryBig,
} from "lucide-react";
import { MUTED, Panel, Pill } from "@/components/primitives";
import { ManageHeader } from "@/components/manage/ui";
import CollectionsPanel from "@/components/collections-panel";
import { ADULT_CATEGORY } from "@/lib/store";
import {
  APP_CATEGORIES,
  GAME_CATEGORIES,
  categoryLabel,
  categorySlug,
  type Category,
} from "@/lib/categories";
import { loadManage, plural } from "@/lib/manage-data";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Categories: the built-in ones in the store's own order with how many apps
 * each holds, and the admin's own categories with every control they had on
 * the old page (create, rename, icon, 18+, reorder, delete).
 *
 * The order shown is the order the lists are declared in — the same order the
 * browse screens use — and is not editable here, because it is not stored
 * anywhere to edit. Moving apps between categories stays where it was: the
 * edit form on an app's page, or a long-press on any app grid.
 */
export default async function ManageCategories() {
  const d = await loadManage();
  const count = new Map<string, number>();
  for (const a of d.apps)
    count.set(a.category, (count.get(a.category) ?? 0) + 1);
  // The 18+ category is only named to someone who can see into it: with the
  // gate shut its apps are already out of `d.apps`, and so is the row.
  const visible = (c: Category) =>
    c !== ADULT_CATEGORY || (count.get(c) ?? 0) > 0;

  return (
    <main className="flex flex-col gap-5">
      <ManageHeader
        back
        icon={Layers}
        title="Categories"
        subtitle="Built-in categories and your own, in store order"
      />
      <div className="grid gap-5 xl:grid-cols-2 xl:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          <CategoryPanel
            title="App categories"
            icon={LayoutGrid}
            categories={APP_CATEGORIES.filter(visible)}
            count={count}
          />
          <CategoryPanel
            title="Game categories"
            icon={Gamepad2}
            categories={GAME_CATEGORIES.filter(visible)}
            count={count}
          />
        </div>
        {d.admin && !d.placeholder ? (
          <Panel
            id="collections"
            icon={LibraryBig}
            title="Your categories"
            aside={
              d.collections.length > 0 ? (
                <Pill>{d.collections.length}</Pill>
              ) : null
            }
            description="Categories of your own, drawn like the built-in ones: a tile, a chip, a shelf and a page. An app can be in several; file it from the edit form on its page, or long-press apps in a list to file many at once. Marking one 18+ hides the category itself from viewers with the gate shut — the apps in it are still gated only by their built-in category."
            flush
          >
            <CollectionsPanel rows={d.collectionRows} />
          </Panel>
        ) : (
          <Panel icon={LibraryBig} title="Your categories">
            <p className={cn("text-sm", MUTED)}>
              {d.admin
                ? "Not available while the library is empty."
                : "Your own categories are managed by admins."}
            </p>
          </Panel>
        )}
      </div>
    </main>
  );
}

function CategoryPanel({
  title,
  icon,
  categories,
  count,
}: {
  title: string;
  icon: typeof Layers;
  categories: Category[];
  count: Map<string, number>;
}) {
  const total = categories.reduce((n, c) => n + (count.get(c) ?? 0), 0);
  return (
    <Panel
      icon={icon}
      title={title}
      aside={<Pill>{plural(total, "app")}</Pill>}
      flush
    >
      <ol className="divide-y divide-[color:var(--border)] border-t border-[color:var(--border)]">
        {categories.map((c, i) => {
          const n = count.get(c) ?? 0;
          return (
            <li key={c}>
              <Link
                href={`/category/${categorySlug(c)}`}
                className="flex min-h-12 items-center gap-3 px-4 py-2 transition-colors hover:bg-[var(--card-2)]"
              >
                <span className="w-6 shrink-0 text-right text-xs tabular-nums text-[color:var(--muted)]">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
                  {categoryLabel(c)}
                </span>
                {c === ADULT_CATEGORY ? <Pill tone="danger">18+</Pill> : null}
                <span
                  className={cn(
                    "shrink-0 text-sm tabular-nums",
                    n === 0
                      ? "text-[color:var(--muted)]"
                      : "text-[color:var(--muted-2)]",
                  )}
                >
                  {n === 0 ? "empty" : n}
                </span>
                <ChevronRight
                  size={18}
                  className="shrink-0 text-[color:var(--muted)]"
                />
              </Link>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
