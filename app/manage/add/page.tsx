import { FolderInput, PackagePlus, SquarePlus } from "lucide-react";
import { Panel, Pill } from "@/components/primitives";
import { ManageHeader } from "@/components/manage/ui";
import AddApp from "@/components/add-app";
import ImportPanel from "@/components/import-panel";
import { STORE_DIRS, STORE_HOST_ROOT } from "@/lib/storage";
import { loadManage, plural } from "@/lib/manage-data";

export const dynamic = "force-dynamic";

/**
 * Add apps & Import: the two ways into the library. Adding by address or
 * Play search on one side, the import folder, the Telegram feed and the
 * review queue they fill on the other. Both panels are the ones the old
 * single Manage page used, unchanged.
 */
export default async function ManageAdd() {
  const d = await loadManage();
  return (
    <main className="flex flex-col gap-5">
      <ManageHeader
        back
        icon={SquarePlus}
        title="Add apps & Import"
        subtitle="New listings, the import folder and the review queue"
      />
      <div className="grid gap-5 2xl:grid-cols-2 2xl:items-start">
        <Panel
          icon={PackagePlus}
          title="Add an app"
          description="Search Google Play by name, or paste a GitHub repository, an F-Droid package or an apkmb page. The panel works out which source it is."
        >
          <AddApp />
        </Panel>
        <Panel
          id="import"
          icon={FolderInput}
          title="Import"
          aside={
            d.waiting > 0 ? (
              <Pill tone="accent">{plural(d.waiting, "file")} waiting</Pill>
            ) : null
          }
          description="The Telegram feed and the import folder both land here. Files the scan cannot place on its own wait below for a decision."
        >
          <ImportPanel
            storePath={`${STORE_HOST_ROOT}/${STORE_DIRS.import}`}
            waiting={d.waiting}
            // Placeholder rows are not folders on disk — offering them as
            // attach targets would create an app named after an example.
            apps={
              d.placeholder
                ? []
                : d.apps.map((a) => ({ slug: a.slug, name: a.name }))
            }
          />
        </Panel>
      </div>
    </main>
  );
}
