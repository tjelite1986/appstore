/**
 * Builds re-signed with the store's own key — one key per package id.
 *
 * Mods change hands. The next build of an app is often signed by a different
 * modder than the last one, and Android refuses to install an update signed
 * with another key, so every switch costs an uninstall and the app's data.
 * A listing with `storeSigned` set is served re-signed with a key the store
 * holds, which makes the modder's key stop mattering to the phone: once the
 * store's build is installed, every later build installs over it.
 *
 * Why one key per package id, not one for the store: Android grants
 * signature-level permissions, `sharedUserId` and the like to any two apps
 * signed with the same certificate. One shared key would let any re-signed
 * mod claim what every other store-signed app guards that way. A key per
 * package gives a re-signed app exactly the reach its own updates need and
 * nothing beyond. (The first version, 2026-10-29, used one key; files still
 * carrying it are re-signed from their original — see `legacy` below.)
 *
 * Who holds the keys decides the split, the same one the F-Droid index uses
 * (see scripts/fdroid-sign.sh). Signing needs a JDK and the keys, and neither
 * belongs in the container, so:
 *
 *   the app     says which files still need a signature, which it refuses to
 *               have signed, and which go back to their original
 *               (GET /api/store-signing), and keeps unsigned ones off the shelf
 *   the host    holds the keys, makes one per package on first need, signs,
 *               keeps the original under `_originals/`, and writes each key's
 *               fingerprint where this module reads it (scripts/apk-resign.sh)
 *
 * Refused, not signed: a file whose manifest names another package than the
 * listing (it would be handed that other app's key) or names it ambiguously,
 * and a file whose own signer cannot be read (stripping the signature must not
 * be a way past the importer's signer check into a store signature). Both stay
 * held back. The checks run on the file that will be signed — the original,
 * where that is what gets signed — and its SHA-256 goes to the script, which
 * signs a private copy only if the hash still matches: the bytes checked are
 * the bytes signed.
 *
 * What it does *not* change: `signingCert` in the meta file stays the key the
 * builds arrived with. That is the importer's trust-on-first-use check — the
 * next drop is compared against the modder's key, not against the store's —
 * so a repackaged build is still refused before it is ever signed.
 *
 * Only `.apk` files. An `.xapk` is a bundle of splits each signed on its own,
 * and re-signing one means unpacking it; those are served as they came.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { apkFacts } from "@/lib/apk-facts";
import { readApkPackageStrict } from "@/lib/apk-manifest";
import { computeSha256, extractSignerSha256 } from "@/lib/apk-verify";
import { resolveInStore } from "@/lib/serve";
import { STORE_DIRS, STORE_ROOT } from "@/lib/storage";
import type { StoreApp } from "@/lib/store";

const STATE_DIR = path.join(STORE_ROOT, STORE_DIRS.state, "apk-signing");
/** Package id → certificate SHA-256, written by scripts/apk-resign.sh. */
const KEYS_FILE = path.join(STATE_DIR, "signers.json");
/** The one shared key of the first version. Read, never signed with again. */
const LEGACY_FILE = path.join(STATE_DIR, "signer.sha256");

const FINGERPRINT = /^[0-9a-f]{64}$/;

export type StoreKeys = {
  /**
   * Whether the host script has ever run. Before it has, there is nothing to
   * wait for, and holding files back for keys that cannot appear would empty
   * the shelf of every storeSigned listing.
   */
  active: boolean;
  /** The shared key of the first version, if it ever existed. */
  legacy: string | null;
  /** Package id → SHA-256 of its certificate, lower-case hex. */
  byPackage: Record<string, string>;
};

export async function storeKeys(): Promise<StoreKeys> {
  let legacy: string | null = null;
  try {
    const value = (await fs.readFile(LEGACY_FILE, "utf8")).trim().toLowerCase();
    if (FINGERPRINT.test(value)) legacy = value;
  } catch {
    // never had one
  }
  const byPackage: Record<string, string> = {};
  let haveKeys = false;
  try {
    const parsed: unknown = JSON.parse(await fs.readFile(KEYS_FILE, "utf8"));
    haveKeys = true;
    if (parsed && typeof parsed === "object") {
      for (const [pkg, fp] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof fp === "string" && FINGERPRINT.test(fp)) byPackage[pkg] = fp;
      }
    }
  } catch {
    // not written yet
  }
  return { active: haveKeys || legacy !== null, legacy, byPackage };
}

/** The key this listing's builds are served with, once the script made it. */
export function storeKeyFor(keys: StoreKeys, packageName: string | undefined): string | null {
  return packageName ? keys.byPackage[packageName] ?? null : null;
}

/** Any certificate the store itself signed with, old or current. */
function isStoreKey(keys: StoreKeys, signer: string | null | undefined): boolean {
  if (!signer) return false;
  return signer === keys.legacy || Object.values(keys.byPackage).includes(signer);
}

/**
 * Whether this build has to be held back: the listing asks for the store's
 * key and the file does not carry this package's key yet.
 *
 * A file whose signer cannot be read counts as waiting too, and so does one
 * signed with another package's key or the old shared one. Serving any of
 * those is exactly the install this feature exists to prevent.
 */
export async function awaitingStoreSignature(
  app: Pick<StoreApp, "storeSigned" | "packageName">,
  abs: string,
  keys: StoreKeys
): Promise<boolean> {
  if (!app.storeSigned || !keys.active) return false;
  if (!/\.apk$/i.test(abs)) return false;
  const expected = storeKeyFor(keys, app.packageName);
  if (!expected) return true;
  const facts = await apkFacts(abs);
  return facts?.signer !== expected;
}

type FileRef = { slug: string; version: string; file: string };

export type PendingFile = FileRef & {
  /** The package whose key signs it — checked against the file's manifest. */
  packageName: string;
  /** Library-relative paths: the served copy, what to sign, the original. */
  path: string;
  source: string;
  /** SHA-256 of `source` as checked here; the script refuses any other bytes. */
  sourceSha256: string;
  original: string;
  /**
   * Whether `original` still has to be made from the served file. False when
   * the served copy is already a store signature and the original exists:
   * then the original is what gets signed, and is left where it is.
   */
  linkOriginal: boolean;
};

export type RefusedFile = FileRef & { reason: string };

export type RestoreFile = FileRef & { path: string; original: string };

export type StoreSigningWork = {
  files: PendingFile[];
  refused: RefusedFile[];
  restore: RestoreFile[];
};

/**
 * Everything the host script has to do: files to sign, files it must not
 * sign (and why), and files of listings switched off that go back to the
 * original they arrived as.
 */
export async function storeSigningWork(apps: StoreApp[]): Promise<StoreSigningWork> {
  const keys = await storeKeys();
  const out: StoreSigningWork = { files: [], refused: [], restore: [] };

  for (const app of apps) {
    for (const version of app.versions) {
      for (const build of version.files) {
        if (!/\.apk$/i.test(build.file)) continue;
        const abs = await resolveInStore(STORE_DIRS.apks, app.slug, version.version, build.file);
        if (!abs) continue;
        const ref = { slug: app.slug, version: version.version, file: build.file };
        const rel = path.posix.join(STORE_DIRS.apks, app.slug, version.version, build.file);
        const originalRel = path.posix.join(
          STORE_DIRS.originals, app.slug, version.version, build.file
        );
        const originalAbs = path.join(STORE_ROOT, originalRel);
        const facts = await apkFacts(abs);

        if (!app.storeSigned) {
          // Switched off: a file the store signed goes back to how it came,
          // if that is still on disk. Otherwise it stays as it is — there is
          // nothing better to serve.
          if (!isStoreKey(keys, facts?.signer)) continue;
          const original = await apkFacts(originalAbs);
          if (original?.signer && !isStoreKey(keys, original.signer)) {
            out.restore.push({ ...ref, path: rel, original: originalRel });
          }
          continue;
        }

        if (!keys.active) {
          // The first run knows what to sign before it has written any key.
        } else if (facts?.signer && facts.signer === storeKeyFor(keys, app.packageName)) {
          continue;
        }

        if (!app.packageName) {
          out.refused.push({ ...ref, reason: "the listing has no package id" });
          continue;
        }

        // What gets signed. Signed by the store already, with the old shared
        // key or another package's: the original, never the copy, so what
        // `_originals/` holds stays what arrived.
        let sourceRel = rel;
        let sourceFacts = facts;
        if (isStoreKey(keys, facts?.signer)) {
          sourceRel = originalRel;
          sourceFacts = await apkFacts(originalAbs);
          if (!sourceFacts?.signer || isStoreKey(keys, sourceFacts.signer)) {
            out.refused.push({
              ...ref,
              reason: "signed with an old store key and no readable original to sign from",
            });
            continue;
          }
        } else if (!facts?.signer) {
          out.refused.push({ ...ref, reason: "the file's own signer cannot be read" });
          continue;
        }

        // One snapshot for the decision: hashed from disk (not the facts
        // cache, which trusts size and mtime) before and after the manifest
        // is read. Unequal means the file moved under the check; the next
        // run judges it again.
        const sourceAbs = path.join(STORE_ROOT, sourceRel);
        const before = await computeSha256(sourceAbs).catch(() => null);
        const manifest = readApkPackageStrict(sourceAbs);
        const sourceSigner = extractSignerSha256(sourceAbs);
        const after = await computeSha256(sourceAbs).catch(() => null);
        if (!before || before !== after) continue;
        if (!sourceSigner || isStoreKey(keys, sourceSigner)) {
          out.refused.push({ ...ref, reason: "the file to sign has no readable signer of its own" });
          continue;
        }
        if (manifest !== app.packageName) {
          out.refused.push({
            ...ref,
            reason: manifest
              ? `the file is ${manifest}, the listing ${app.packageName}`
              : "the file's package id cannot be read unambiguously",
          });
          continue;
        }

        out.files.push({
          ...ref,
          packageName: app.packageName,
          path: rel,
          source: sourceRel,
          sourceSha256: before,
          original: originalRel,
          linkOriginal: sourceRel === rel,
        });
      }
    }
  }
  return out;
}
