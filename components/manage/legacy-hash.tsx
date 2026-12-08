"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Manage used to be one page of anchored cards (`/manage#import`, …). Those
 * addresses live on in bookmarks and old messages, so an anchor that names a
 * card which now has a view of its own is sent there.
 */
const MOVED: Record<string, string> = {
  import: "/manage/add#import",
  collections: "/manage/categories",
  sources: "/manage/sources",
  behind: "/manage/updates",
  misnamed: "/manage/storage#misnamed",
  older: "/manage/storage#older",
  duplicates: "/manage/storage#duplicates",
  modders: "/manage/activity#modders",
};

export default function LegacyHash() {
  const router = useRouter();
  useEffect(() => {
    const follow = () => {
      const to = MOVED[window.location.hash.slice(1)];
      if (to) router.replace(to);
    };
    follow();
    // A hash typed or followed while already on the overview does not mount
    // the page again.
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [router]);
  return null;
}
