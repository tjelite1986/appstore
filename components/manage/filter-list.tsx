"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A long list with a search box and, optionally, filter chips.
 *
 * The rows are drawn on the server (they carry links, thumbnails and the odd
 * client button) and handed over as nodes; this component only decides which
 * of them to show. Each row brings the text it is found by and the tags the
 * chips filter on, so nothing is re-derived in the browser.
 */
export type FilterItem = {
  key: string;
  /** What the search box matches against, lower-cased here. */
  text: string;
  /** Values the chips filter on; a row may carry several. */
  tags?: string[];
  node: React.ReactNode;
};

export default function FilterList({
  items,
  filters = [],
  placeholder = "Search",
  empty = "Nothing matches.",
  label,
  initialTag,
  limit = 25,
}: {
  items: FilterItem[];
  filters?: { value: string; label: string }[];
  placeholder?: string;
  empty?: string;
  /** Accessible name of the search box. */
  label: string;
  /** A chip to start on, e.g. from a link on the overview. */
  initialTag?: string;
  /**
   * Rows drawn before "Show all". A list of every app is a few hundred icons
   * on a phone over a home line; a search or a chip narrows it instead.
   */
  limit?: number;
}) {
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(initialTag ?? null);
  const [all, setAll] = useState(false);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        (!tag || i.tags?.includes(tag)) &&
        (!q || i.text.toLowerCase().includes(q)),
    );
  }, [items, query, tag]);
  const visible = all || query.trim() ? shown : shown.slice(0, limit);

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-3 border-b border-[color:var(--border)] px-4 py-3">
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[color:var(--border)] bg-[var(--card-2)] px-3 focus-within:border-[color:var(--accent)]">
          <Search size={17} className="shrink-0 text-[color:var(--muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            aria-label={label}
            className="min-w-0 flex-1 bg-transparent py-2 text-[15px] outline-none placeholder:text-[color:var(--muted)] [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="-mr-1 flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--pill)]"
            >
              <X size={16} />
            </button>
          ) : null}
        </label>
        {filters.length > 0 ? (
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Filter"
          >
            {[{ value: "", label: "All" }, ...filters].map((f) => {
              const on = (tag ?? "") === f.value;
              const n = f.value
                ? items.filter((i) => i.tags?.includes(f.value)).length
                : items.length;
              return (
                <button
                  key={f.value || "all"}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setTag(f.value || null)}
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors",
                    on
                      ? "border-transparent bg-[var(--accent)] text-white"
                      : "border-[color:var(--border)] bg-[var(--card-2)] text-[color:var(--muted-2)] hover:bg-[var(--pill)]",
                  )}
                >
                  {f.label}
                  <span className="tabular-nums opacity-75">{n}</span>
                </button>
              );
            })}
          </div>
        ) : null}
        <p className="text-xs text-[color:var(--muted)]" aria-live="polite">
          {visible.length === items.length
            ? `${items.length} shown`
            : `${visible.length} of ${items.length} shown`}
        </p>
      </div>
      {shown.length > 0 ? (
        <>
          <ul className="divide-y divide-[color:var(--border)]">
            {visible.map((i) => (
              <li key={i.key}>{i.node}</li>
            ))}
          </ul>
          {visible.length < shown.length ? (
            <button
              type="button"
              onClick={() => setAll(true)}
              className="flex min-h-11 w-full items-center justify-center border-t border-[color:var(--border)] text-sm font-medium text-[color:var(--accent-text)] hover:bg-[var(--card-2)]"
            >
              Show all {shown.length}
            </button>
          ) : null}
        </>
      ) : (
        <p className="px-4 py-6 text-sm text-[color:var(--muted-2)]">{empty}</p>
      )}
    </div>
  );
}
