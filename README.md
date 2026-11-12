# App Store

A standalone store front for the APK archive — the section that used to live
inside elite-v2 at `/store`, rebuilt as its own app.

**The catalog is read off disk. There is still no database of its own.** Apps come from the library at `STORE_ROOT`: the APKs
decide which versions exist, `meta/<slug>.json` supplies the words, and the
images come out of `icons/`, `banners/` and `screenshots/`. Nothing writes to
the library yet — files get there by hand.

## Running it

```
npm install
npm run dev      # http://localhost:3030
```

Point `STORE_ROOT` at a directory to run against a different library.
An admin account and `STORE_ADMIN_TOKEN` gate the import routes — see below.

## The library

```
$STORE_ROOT
├── apks/         <slug>/<version>/<file>.apk|.xapk
├── icons/        <slug>.png
├── banners/      <slug>.jpg
├── screenshots/  <slug>/<n>.jpg
├── meta/         <slug>.json
├── _import/      drop zone; _review/ holds what needs a decision,
│                 _discarded/ what was rejected
└── _state/       bookkeeping, not content: the Telegram cursor, the last
                  source report, and store.db with the per-account rows
```

`lib/storage.ts` is the only place those paths are named; `lib/store.ts` reads
the content half and `lib/import.ts` is the only thing that writes any of it.
Override the root with `STORE_ROOT`; `STORE_HOST_ROOT` is what Manage shows
people, since inside Docker the root is `/store` and that is not a path they
can drop a file into.

**An app is a slug with an `apks/<slug>/` directory, a `meta/<slug>.json`, or
both.** A folder of APKs with no meta file still appears — named after its slug,
developer "Unknown" — so a fresh drop is visible before anyone has written a
description for it. A meta file with no APKs appears too, with no download.

Every field of a meta file is optional:

```json
{
  "name": "Photo Editor Pro",
  "developer": "Lumen Labs",
  "category": "Editor",
  "tagline": "Layers, masks and curves on your phone",
  "description": "The long text on the detail page.",
  "packageName": "com.lumen.photoeditor",
  "rating": 4.6,
  "ratingCount": 128,
  "added": "2026-08-20T09:00:00Z",
  "hidden": false,
  "iconBackground": "#ffffff",
  "iconFit": "contain"
}
```

`category` is matched case-insensitively against the six the sketch names;
anything else lands in **Other**, whose tile only appears while something is in
it. `added` overrides the date derived from the files. `hidden` keeps an app out
of the catalog without deleting it.

`iconBackground` is the plate behind the icon, and it exists because the
fallback gradient is the wrong answer for a *present* icon. An app with no
artwork gets a gradient keyed on its slug; an icon drawn as a transparent logo
with no square of its own — ytdlnis, Obtainium — is then that same gradient
with a logo on top, a different colour on every shelf. Setting one flat colour
here replaces the gradient for that app: hex only (`#rgb`, `#rrggbb`,
`#rrggbbaa`, and `#00000000` for no plate at all), refused rather than ignored
if it is anything else, and absent means the gradient, which is right for every
icon that brings its own background. The swatches under **Icon** in *Edit
listing* on the app's page are the way to set it; it applies wherever that icon
is drawn, including a carousel where it stands in for a missing banner.

`iconFit` is the other half of the same decision. Icons are drawn to fill their
square and are cropped to it, which is right for the ones that are square. A
wide wordmark loses its ends that way, so `"contain"` fits the whole image
inside the box with a small margin instead — the margin is part of it, because
a logo hard against the edge of its plate reads as a mistake. `"cover"` is the
default and writing it removes the key. Same place in the form: **Fill** /
**Fit inside** under the swatches. A meta file that will not parse is logged
and skipped — the app still appears if it has APKs, and disappears if it does
not.

Sizes, versions and dates are never read from meta: they are the files. The
newest version by numeric comparison is the one the catalog shows, and the rest
stay reachable under "Older versions" on the detail page — that is what an
archive is for.

The catalog is cached in process for 10 seconds (`STORE_CACHE_MS`), so a page
load does not restat the whole library and a new import shows up on its own.

### When the library is empty

Every screen would be blank, which says nothing about whether the layout works,
so `lib/catalog.ts` — the hand-written stand-in from the layout build — takes
over until the first real app lands. Manage says which of the two is showing.

## The importer

Drop `.apk` / `.xapk` files in `_import/` and press **Scan now** on Manage (or
`POST /api/import/scan`). This is the only part of the app that writes to the
library, which is why the mount is no longer read-only.

For each file the scan reads the *real* identity out of the binary
`AndroidManifest.xml` — package id, versionName, versionCode — with no aapt
involved: `lib/apk-manifest.ts` walks the zip's central directory and inflates
only the manifest entry, so a 244 MB APK costs a few windowed reads rather than
244 MB of RAM. `lib/apk-verify.ts` pulls the signer certificate out of the APK
Signing Block (v2/v3) and hashes it — the same fingerprint `apksigner` reports.
The filename is parsed too, as a fallback and as a corrective: a mod APK that
declares `versionName` "9999" so it never looks outdated loses to the version
in its own name.

Then it decides, and the decision is deliberately narrow:

| | |
|---|---|
| package id matches exactly one app | attach |
| every non-noise name token is covered by exactly one app | attach |
| anything else | park it in `_import/_review/` |

"Noise" is the release-name vocabulary that says nothing about *which* app it
is — Pro, Mod, Premium, Unlocked, v2, the site credit in the filename — so
`CCleaner Pro v26.12.1 - androforever.com.apk` still finds CCleaner.

Attaching moves the file to `apks/<slug>/<version>/` and fills the two gaps in
`meta/<slug>.json` that are facts about the binary — `packageName` and
`signingCert` — without touching anything a person wrote there. The signer is
trust-on-first-use: the first APK pins the certificate, and a later drop signed
with a **different key is refused**, because that is how a repackaged APK would
take over an app someone has already installed. Only an explicit *Attach
anyway* from the review queue re-pins it.

A file younger than 60 seconds is left alone — a Samba or SFTP drop appears in
the directory at its first byte, and importing half an APK would park a corrupt
file with a plausible-looking entry.

### The review queue

A parked file gets a `.json` sidecar beside it holding what the scan worked
out. The sidecar *is* the queue — there is no index to drift out of sync with
the folder — and its file name is the item's identity. Manage lists them with
the reasons spelled out (`no_match`, `ambiguous`, `duplicate`,
`signer_mismatch`) and offers: attach to a suggested or chosen app, create a
new app from the drop, or discard.

The sidecar records what the file *is*; who it might be is worked out again on
every read. A verdict of "no app looks like this" is a statement about the
catalog at the moment the file landed, and the catalog is at its emptiest
exactly then — a queue that kept the old answer would insist there is nothing
to attach to long after the app was added. An item that now resolves is listed
as `now_matches` with the target preselected; nothing is moved by a read.

Discard moves the file to `_import/_discarded/` rather than deleting it, as
does a version folder's previous binary when one is replaced. A wrong click on
a 200 MB APK should not be final; the folder is trivial to empty by hand.

### Signing with the store key

Android only installs an update signed with the same key as the installed
app. Mods change hands — the next build of an app is often a different
modder's, signed with a different key — and every switch costs an uninstall
and the app's data. A listing set to **Sign with the store key** (the switch
in its edit form; on by default for listings created from now on) is served
re-signed with one key the store holds, so once the store's build is on a
phone, every later build installs over it, whoever made it.

The split is the F-Droid index's: the key and the JDK stay on the host.
`scripts/apk-resign.sh` (every 5 minutes, and first thing in every index
build) asks `GET /api/store-signing` which `.apk` files of such listings do not
carry the store's key yet, signs each with `apksigner`, checks the copy
verifies with that key, keeps the original as a hard link under
`_originals/<slug>/<version>/`, and renames the signed copy over the served
file. It writes the key's fingerprint to `_state/apk-signing/signer.sha256`,
where the app reads it.

Until a file is signed it is not served: the download route and the F-Droid
APK route answer 503, and the signed indexes leave it out. A phone that got
the modder's copy in the meantime could never take the next build over it,
which is the one thing the setting is for.

What does not change is the importer's check. `signingCert` in the meta file
stays the key the builds *arrived* with, and the next drop is compared against
that — so a repackaged build is still refused before it is ever signed.
`.xapk` bundles are served as they came; their splits are signed one by one
and re-signing them means unpacking. Turning the setting off stops new
signing and leaves files already signed as they are; the originals are in
`_originals/`.

Some apps check their own signature and break when re-signed. That is what
the switch is per listing for.

### Adding an app from a source

Manage's "Add an app" takes one address and works out who it belongs to
(`lib/sources/detect.ts`): a github.com URL or `owner/name` is GitHub, an
f-droid.org page is F-Droid, and anything else is a Play search. A bare package
id could be either store, so both ways stay one click apart rather than being
guessed at.

The three differ in one way that decides everything else — whether they hand
out binaries.

| Source | Words and pictures | The APK |
|--------|--------------------|---------|
| Google Play | name, description, icon, banner, screenshots | never |
| GitHub releases | repo name and description | newest release with an APK |
| F-Droid | name, summary, full description, icon | the recommended build |

An app added from GitHub or F-Droid therefore arrives complete: the file is
downloaded, checked and on the shelf before the request answers. The download
is staged under `_import/_sources/` and handed to `attachApk` — the importer
owns the signer pin and the layout under `apks/`, and a source may not talk its
way past a signer mismatch any more than a dropped file can. What lands is
named from the manifest inside the APK, not from the release tag: the two
disagree often, and a tag is what the author called the release.

Two hazards get the same treatment in both directions (`lib/sources/net.ts`):
`content-length` is a claim, so bytes are counted as they arrive, and a login
page is served with HTTP 200 like anything else, so a download is checked for
being a zip before anything trusts it.

#### Play, in particular

Play (`google-play-scraper`, `lib/sources/play.ts`) turns a listing into
`meta/<slug>.json` plus `icons/`, `banners/` and up to eight `screenshots/`.
**No APK is ever fetched** — Google does not serve them to anyone but the Play
client, and this store hosts what it was given.

So what it creates is an entry with no versions: a shelf with the label already
printed. That is the useful part. The importer matches a drop on its package
id, and an empty catalog is exactly why every download parks as "no matching
app" — describing the app first is what lets the next one attach itself.

A package already in the catalog is refused rather than added twice: two rows
for one package id read as ambiguous to the matcher, which would quietly stop
*every* future drop of that app from attaching.

Play's genres map onto the store's own categories in a small table, and the
guess is meant to be overridden by hand in the meta file. Nothing maps to
Adults — Play has no such listings.

Search results are admin-gated, the outbound request included: it is made in
this server's name, and an open one is a scraping proxy. Their icons come
through `/api/sources/play/icon`, because the CSP is `img-src 'self'` and
widening it for one admin screen would weaken every page.

Play's `summary` arrives HTML-escaped while its `description` does not, so
listing text is decoded on the way in (`decodeEntities`) — otherwise a shelf
reads `lyrics &amp; videos`, and React, which escapes what it renders, was
never going to undo it.

#### Filling an app in from Play

An app created from a dropped APK knows three things about itself: a name taken
from the file, the package id in the manifest, and the signer the importer
pinned. Nothing anybody would want to read. The same listing that would have
described it had it been added from Play describes it just as well afterwards
— so the review queue offers the lookup at the one moment the package id is in
hand and the shelf is still empty.

**Offered, never taken automatically.** A package id says which app a build is
a build of, not which build it is: the store's Instagram Piko is a patched
client under `com.instagram.android`, the id Play answers for with Meta's own
listing. So "Look up on Play" shows the listing — icon, developer, tagline,
what it would bring — and "New app from this" is a second click. `GET
/api/sources/play?packageId=…` reads and writes nothing; the decision travels
with the write as `fillFrom`.

The write itself (`fillFromPlay`) **fills gaps and never overwrites**. That is
what makes it safe to click: the name worked out from the file is exactly what
distinguishes "Instagram Piko" from stock Instagram, and a hand-written tagline
is somebody's work. Existing values come back in the answer as `kept`. Images
are the same — an icon already on disk stays, and screenshots are all-or-
nothing, since a folder holding two of someone's and six of Play's is worse
than either. `source` is only written when the caller passes one, so an APK
that came from Telegram or a GitHub release keeps the origin its update check
compares against.

What was filled is stamped into `playMeta` beside the words themselves —
package id, listing URL, when, and which fields — because the app where this
matters most is the one whose description does not quite sound like the build
that was installed. A second fill that finds everything already there writes
nothing at all, stamp included: re-stamping would replace a true record with an
empty one.

The same pair works on an app that is already in the catalog: `POST
/api/sources/play/fill` with `{slug, packageId}` fills in a shelf that has been
bare since it was imported. It refuses a slug the catalog does not list, so a
fill can never be the thing that conjures an app.

The preview icon is inlined into the lookup answer as a `data:` URL rather than
pointed at the icon proxy. The proxy is admin-gated and an `<img>` sends no
header, so an admin holding the shared token instead of a session would see a
broken image in the one place they are being asked to recognise an app.

A Play listing keeps no download button on its detail page — it links to Play
instead, and the stat cell says "On Play" rather than dressing an upstream
version up as one this library holds.

### Keeping a source up to date

The Sources card on Manage counts the apps each source carries and asks them
what they have now (`lib/sources/updates.ts`, `GET /api/sources/check`).
Fetching is a separate button, named after what the check found: a check is a
handful of API calls, a fetch is every new release downloaded over a home line.

"Newer" is decided by the upstream's own name for a release — a GitHub tag, an
F-Droid version code — which each install records in `source.releaseTag`.
Comparing version strings instead would re-fetch the same 200 MB file every six
hours, because the manifest rarely says what the tag says.

`appstore-sources.timer` runs the same thing with `install` on, every six
hours. `GITHUB_TOKEN` in the compose env file is worth setting once more than a
handful of repositories are watched: anonymous GitHub requests are 60 an hour
for the whole machine, and that limit is the first thing a timer hits.

Every run, the timer's or the button's, leaves its report in
`_state/sources.json`. Manage reads it back: the "Behind" tile counts the apps
whose upstream has a release the library does not hold, plus the checks that
failed, and the "Behind upstream" card lists them with what is held against
what upstream offers (admins only, like the route that produced it). Since the timer fetches what it can, what stays on that
card from GitHub and F-Droid is a release the importer refused over its signer — decided in the
review queue — or an address that no longer answers. The card is cut to the
same 18+-gated list as the rest of Manage, so a gated app is never named on it.

Play apps are checked too, and never fetched. The check asks Play for the
version its page shows and compares it with the newest build the library
holds, with `compareVersions`: a library ahead of Play is current, a library
behind it is reported as `behind` — a status apart from `available`, so the
"Fetch N updates" button and the timer's count name only what a fetch will
actually take. "Varies with device" is `unavailable`; a package Play no longer
lists says so in its detail. The snapshot in `source.playVersion` is not
consulted: it is what Play said the day the shelf was made.

A modified build carries its modifier's version number and would read as
behind on every run. The "Not a Play build" button on its row (`POST
/api/sources/track` with `{slug, track: false}`) writes `source.untracked` on
the listing; the check skips it, and the card lists it under "not compared"
with a "Track again" button that takes the mark off. The route accepts Play
apps only — a GitHub or F-Droid app that is behind gets fetched.

### The Telegram feed

A public channel posts APKs; `lib/telegram.ts` pulls the new ones into
`_import/` and the importer takes over from there. **Sync now** on Manage, or
`POST /api/telegram`.

MTProto with a *user* session, not the Bot API and not a bot: `getFile` caps a
bot at 20 MB and the channel posts 100–200 MB files. Credentials come from the
environment — `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, `TELEGRAM_SESSION`,
`TELEGRAM_CHANNELS` — and an empty session makes the sync a no-op rather than
an error. The session string is made by `scripts/telegram-login.mjs`, run
once on the host; the app itself never logs in.

`POST` returns as soon as the run starts. A run downloads up to five files of
up to 400 MB and then sits out the importer's 60-second quiet period before
scanning, which is minutes — no proxy would hold that request open. Progress is
read back with `GET`, and Manage polls it while a run is going.

The cursor and the file ledger live in `_state/telegram.json` (elite-v2 kept
them in two SQLite tables; this is the only thing in the standalone store that
wanted a database). Written through a temp file and renamed, because a
half-written state file reads as *no* state — which would reset every cursor
and re-download the channel. A first sync looks only at the newest 20 posts;
after that the cursor drives it, oldest-first, so a run cut short by the file
cap resumes where it stopped. Failed transfers sit behind the cursor and are
retried by message id for three runs.

This is the only sync reading the channel. elite-v2 ran the same sync on its
own 15-minute job until its store section was removed; nothing else holds a
cursor for it now.

### Who may run it

The store answers on a public hostname, and the write routes — the import scan,
the review decisions and the Telegram sync — move and discard files. Browsing
and downloading need nothing; those three need an admin.

**A person signs in.** The store keeps its own accounts: `users` and
`sessions` in `_state/store.db`, beside the per-user tables. `/login` takes an
email and a password (scrypt, `lib/password.ts`) and sets an HttpOnly session
cookie scoped to this host alone; only the token's SHA-256 is stored, and
signing out deletes the row. `role === "admin"` opens the routes. Failed
attempts are throttled per client address and per email
(`lib/login-throttle.ts`). There is no sign-up page — accounts are made with
`scripts/users.cjs`, run inside the container:

```sh
docker exec -i -e PASSWORD=... <container> node - add someone@example.com admin < scripts/users.cjs
docker exec -i <container> node - list < scripts/users.cjs
```

`passwd`, `role`, `remove` and `import` are there too; `import` keeps account
ids, which is how accounts from the app this store used to borrow its login
from came across without orphaning anyone's saved apps.

A cookie is the one credential a browser attaches on its own, so writes
authenticated that way also have to come from this store's own pages: the
`Origin` on an unsafe method must match the host. `SameSite=lax` is not enough
on its own here — every host under one parent domain counts as the same site, so a
sibling service, or a file this store serves back, would otherwise be trusted.
Reads skip the check; a cross-site navigation cannot read what it gets. Sign-in
and sign-out are held to the same rule.

**A timer sends a token.** `scripts/cron.sh` has no browser and no session, so
`STORE_ADMIN_TOKEN` stays as the machine credential in the
`x-store-admin-token` header.

**Unset means closed**, not open — an unset token matches nothing, and with no
admin account nobody signs in as one. `lib/admin.ts` and `lib/auth.ts` are the
whole of it.

## Serving files

The library is outside the repo, so `public/` cannot reach it and two route
handlers do the work instead:

| Route | Serves |
|---|---|
| `/api/media/<dir>/<file>` | icons, banners and screenshots — and nothing else: `meta/` and `apks/` are not reachable through it |
| `/api/download/<slug>?v=<version>` | the APK, `Content-Disposition` set, `Range` honoured so an interrupted phone download resumes |

Media URLs carry `?v=<mtime>` and are served `immutable`: replacing an icon
changes its URL, so nothing serves stale bytes under a fresh name. Both handlers
resolve the path and refuse anything that lands outside `STORE_ROOT`, symlinks
included. The version in a download URL is looked up in the catalog rather than
trusted from the query string.

## On a phone

There is no Android client here, and there is not going to be one. The store
speaks F-Droid's repository format instead, which is enough for
[Obtainium](https://github.com/ImranR98/Obtainium) to subscribe to it — and
Obtainium already does the parts a client is actually made of: search, per-app
version tracking, background update checks, and the install session. Add one
URL there and the shelf is on the phone.

| Route | Serves |
|---|---|
| `/fdroid/repo/index.xml` | the shelf a signed-out visitor sees, as an index |
| `/fdroid/repo/entry.jar` | the signed pointer a current F-Droid client asks for first |
| `/fdroid/repo/index-v2.json` | what that pointer vouches for |
| `/fdroid/repo/index-v1.jar` | the same shelf in the older signed format |
| `/fdroid/repo/<slug>_<version>.apk` | a file from it |
| `/fdroid/repo/obtainium.json` | the same shelf as an Obtainium import file |
| `/fdroid/t/<token>/repo/…` | all of them, as one account |

Entering the bare hostname is enough: Obtainium tries `/index.xml`,
`/repo/index.xml` and `/fdroid/repo/index.xml` in turn, and the third answers.
Settings shows the account's URL, copies it, draws it as a QR code for the
phone's camera, and can replace it — which is also how a leaked one is revoked.

The URL adds one app at a time, and no repository can do better: Obtainium's
search dialog is hardcoded to `onlyOneSelectionAllowed`. The whole shelf at
once goes through the import file instead, which is also the only route in that
names the source explicitly — it has to, because the F-Droid repo source sets
`neverAutoSelect`, so a bare URL list is handed to the generic HTML scraper and
that would read `index.xml` as a web page.

The token is in the path because there is nowhere else for it to go.
Obtainium's F-Droid source sends no cookie, cannot be given a request header,
and strips every query parameter but `appId` off the URL it was configured
with; the path is what survives. So the URL is a bearer credential and the page
that shows it says so. It buys one thing — reading the library as its owner,
Adults included — and the signed-out URL is the strict reading, exactly as the
website is (`lib/repo-token.ts`).

Obtainium's index is the old `index.xml`, not `index-v1.json`, because that is
what it reads — with an HTML parser rather than an XML one, which is why
nothing in it is a void HTML element. It carries no APK hashes, version codes
or signatures: Obtainium reads none of them, and each would mean opening every
APK on the shelf on every index request (`lib/fdroid-index.ts`).

An app is in either index only if it has a package id and an APK on this host.
A listing linked to Play or to a GitHub release has nothing for a client to
download from here, and an entry keyed on anything but the real package id
would install once and then never notice its own updates.

### The signed index

Obtainium cannot do one thing: notice an app that is not already on the phone.
Its F-Droid source tracks apps you added, one at a time, so a new listing on
the shelf reaches nobody. A client that *subscribes* to a repository — the
official F-Droid app, Droid-ify, Neo Store — lists the whole thing, and for
that it wants the catalog as JSON, with every APK's SHA-256, version code and
signer, under a signature.

Both signed formats are published, because a client picks one by probing.
Index-v2 is what a current client asks for first: it fetches `entry.jar`, a
signed jar holding nothing but the SHA-256 and size of `index-v2.json`, then
fetches that document unsigned and checks it against the entry. A 404 on
`entry.jar` sends it back to `index-v1.jar`, the older shape, where the whole
catalog sits inside the signed jar itself. Publishing only v1 works and costs
every sync a wasted round trip; publishing only v2 would break the first old
client that showed up. Both cost one document each per signing run.

All three of those come from the bytes of the file, so `lib/apk-facts.ts`
caches them in `_state/store.db` on the path plus `(size, mtime)`. The first
build reads 3.5 GB; every build after it reads a `stat` per file.

The signature is why this is not a route. Signing needs a JDK, and a repository
key inside the container image is a key inside every copy of that image — so
the split is the one the timers already use, and `scripts/fdroid-sign.sh`
is the other half:

    the app     GET /api/fdroid/index-v1  →  the document, whole
                GET /api/fdroid/index-v2  →  the other one
    the host    zip it, jarsign it, drop the result in _state/fdroid/<variant>/

For v2 the host also writes `entry.json`, because it describes bytes the host
produced: the SHA-256 and size of the file it just received, plus that file's
own timestamp echoed back in the `x-index-timestamp` header. So the response
body is hashed exactly as it arrived — nothing reformats it on the way to disk,
because a pretty-printer between the two would publish an entry that no longer
describes the file beside it.

A signature cannot be per request, so there are exactly two documents — `all`
and `clean`, the shelf with Adults and without — and the token in the URL picks
between them, the same decision the unsigned index makes per request. The key
is generated on first run into `_state/fdroid/`, beside its password in plain
text, and it never moves: a client pins its fingerprint, so replacing it means
every subscribed phone has to remove the repository and add it again. Whether
that directory belongs in a backup is a decision, not a default — a key in a
versioned backup cannot be taken back out of it, and the indexes beside it are
rebuilt from nothing in seconds. Settings shows that fingerprint on the
URL (`?fingerprint=…`) once something has been signed.

Icons are the one field a client does not follow but *composes*, and it
composes two different addresses depending on which field it read the name
from — `<repo>/icons-<dpi>/<name>` from the flat `icon`, or
`<repo>/<packageName>/en-US/<name>` from the localised one. Both are written
and the repository route answers both, with the same file: this library keeps
one icon per app and no density buckets, so every bucket a client asks for is
the same PNG the website serves. Index-v2 removes the guessing: there a name
is a repository-relative path the client is handed
(`/<packageName>/en-US/<name>`) rather than a rule it applies, so one field
serves it and the route already answers that shape.

An APK with no v2/v3 signing block is left out of the signed index rather than
listed without a `signer`. A client that installed it would have nothing to
check the *next* version against, which is the one guarantee a repository is
for. The job prints what it left out and why, so a missing app has an answer.

## What an account keeps

Everything a person can *see* about an app is a file — that is the point of the
library, and it is why the catalog is a directory tree rather than a database.
What a person *did* is not like that. Saving an app and marking one installed
are per-account facts with no natural file to live in, they are written far
more often than the catalog changes, and two tabs can write them at the same
moment. So there is one small SQLite database, `_state/store.db`, holding the
tables keyed on the store's own account id (`lib/db.ts`):

| Table | Row |
|---|---|
| `user_saved` | this account keeps this slug |
| `user_installed` | this account has *this version* of this slug |
| `user_prefs` | what this account has answered — so far, its age |
| `user_repo_token` | the secret in this account's repository URL (above) |

One table there is none of those things. `apk_facts` is a cache: the SHA-256,
version code and signer of an APK, keyed on its path and invalidated by
`(size, mtime)`. It is in this database because it is written per file and read
per index build, and it is safe to delete — every row can be recomputed by
reading the file again (`lib/apk-facts.ts`).

The version in `user_installed` is the whole reason that table is not a flag.
An update is derived, never stored: the library knows the newest file, the row
knows what the person took, and Updates lists the apps where the first is newer
than the second (`lib/user-state.ts`). Nothing has to be recomputed when an APK
lands — the next read simply answers differently.

Nothing here can see the phone, so "installed" is a claim the person makes on
the detail page rather than something discovered, and the UI says so. The
routes still check it: a version that is not in the library is refused, or an
app could sit on Updates forever claiming an update it already has.

`user_id` is the id from the store's own `users` table (the import kept the
ids accounts had when the store borrowed elite-v2's login, so older rows still
line up). Only `sessions` carries a foreign key; the per-user tables do not, so
`scripts/users.cjs remove` deletes their rows itself, and `add` clears any rows
left under the new id by an account removed some other way. Settings still offers to
drop the rows belonging to the account that is looking.

The per-user controls are absent for a signed-out visitor rather than present
and inert. Browsing never needed a login and still does not; a bookmark that
silently keeps nothing is a worse answer than no bookmark.

| Route | Does |
|---|---|
| `GET /api/me` | who is here, plus their saved slugs and installed versions |
| `DELETE /api/me` | forget everything about this account |
| `POST /api/me/saved` | `{ slug, saved }` — the state to end in, not a toggle |
| `POST /api/me/installed` | `{ slug, version }`, or `version: null` to forget |
| `POST /api/me/repo` | a new repository token, revoking the old URL |

Writes take any signed-in account, not just an admin (`requireUser` in
`lib/admin.ts`), and still require a same-origin `Origin` — `SameSite=lax` does
not separate two hosts under one parent domain. The shared admin token is
deliberately not accepted: it belongs to the timers, and a timer is not a
person.

## Where it comes from

The layout follows `code/docs/elitev3/app-store.json`, a Layout Studio export.
That file is the spec: it fixes the chrome, the screen list, the block order on
Home and the theme (dark, blue `#2563eb`, plum background, 4px radius, roomy
density, system sans). `lib/theme.ts` re-declares those tokens as CSS custom
properties with the same names Layout Studio uses, so a block here and the same
block in the sketch resolve to identical colours and spacing.

`docs/` is not in this repo — it is local working space.

### The 2026-10-27 restyle

The look no longer follows the sketch; it follows the big phone app stores.
The tokens keep their names, only the values changed:

- **True black** page, `#161618` / `#252528` cards, 18px card radius, app
  icons at a 24% corner (`--icon-radius`), a `#3d8bff` accent.
- **Header**: an "App Store" wordmark, search and the account. Manage, Saved
  and Settings moved to the new **Menu** screen (`/menu`) with Updates, My
  apps and Game Mods as round shortcuts.
- **Floating bottom bar** with four tabs — Home, Games, Apps, Menu. The update
  count sits on Menu.
- **Shelves** come in three shapes: a hero carousel of banners
  (`hero-carousel.tsx`), big-icon shelves with a round get button under each
  (`icon-shelf.tsx`), and paged columns of three rows (`app-columns.tsx`);
  banner cards (`feature-card.tsx`) give single apps room. The round button is
  a link to the app page, never a direct download (`GetButton` in
  `primitives.tsx` says why).

### Where this diverges from the sketch, and why

- **Shelf columns.** The sketch asks for 6 columns (Recently Added) and 4
  (Communication). At 390px with roomy density that is a 40px cover. The sketch
  number is kept as the widescreen column count and the grid steps down on
  narrow screens.
- **Carousel card width.** The sketch sets 80px, which at 16:9 is an 80×45 card
  — narrower than the text under it. 80px is kept as the phone width and the
  card grows from `sm:` up.
- **Changelog heading.** Layout Studio's changelog block has no title field, so
  the sketch could not give it one. "What's new" was added so the section does
  not read as a stray list between two headed sections.
- **Material Symbols.** The sketch names three (`ms.handyman`,
  `ms.videogame_asset`, `ms.deployed_code_update`). Bundling a second icon font
  for three glyphs is not worth a self-hosted font file, so the nearest lucide
  equivalents stand in.
- **App icon in the top bar.** The sketch sets `appIcon: "home"` — a house next
  to the word APPSTORE. Kept as drawn; likely worth a second look.
- **Empty blocks are skipped.** A real library fills up unevenly, and a heading
  over an empty grid reads as a bug, so Home only renders the sections that have
  something in them.

### Screens

The sketch's five tabs and three top-bar destinations, plus two the sketch
implies but does not draw:

| Route | From |
|---|---|
| `/` Home | sketch, block for block |
| `/apps`, `/games`, `/search`, `/updates` | sketch (only Games carried blocks) |
| `/manage`, `/saved`, `/settings` | sketch (top bar). Manage opens on a strip of numbers and splits into work (add, import, review) and state (sources, old versions, shared ids, recent); Settings is the account card, the phone (URL + QR), the 18+ switch and, for admins, the store's own facts. The sketch's Appearance rows were dropped: the theme is a constant in `lib/theme.ts`, and a row that cannot be changed is not a setting |
| `/app/[slug]` | not drawn; the sketch describes what tapping a cover opens |
| `/category/[cat]` | not drawn; the Categories tiles have to land somewhere |

Installed is no longer a nav destination — it is the "Up to date" section of
Updates.

Search works: it is a plain GET form over the in-memory catalog, so the query
lives in the URL. Every other chip row is still a shape.

## Mounting it under a path

By default the store expects a host of its own and lives at the root. It can
also run as a *section* of a larger site — same origin, one prefix down:

```
STORE_BASE_PATH=/store npm run build
```

That is Next's `basePath`, so it has to be set at **build** time: every link,
asset URL and route in the output is written with the prefix, and the proxy in
front hands the path through unchanged rather than stripping it. Next rewrites
`<Link>`, `router.push` and `next/image` on its own; a string passed to `fetch`
and a URL built from `window.location.origin` it cannot see, so those go
through `withBasePath()` in `lib/base-path.ts`.

Two things live outside the app and have to be told:

- `APPSTORE_URL` in `scripts/cron.env` — the timers call the store's own
  routes, so the prefix belongs in that URL.
- The site linking here. A path this app answers is not a route of *that*
  app, so its links must be real navigations (`<a>`), not client-side ones,
  and a service worker scoped to the root should let the prefix alone.

**The F-Droid repository does not have to move with it.** A signed index
carries exactly one address, baked in when the signing job runs, and a phone
that subscribed months ago is still holding the one it was given. Set
`FDROID_PUBLIC_URL` to pin where the repository answers, keep that path routed
to this app, and the store's pages can move without anything being re-added by
hand. Unset, the address is derived from the request as before.

## Deploying

Built on the host and bind-mounted into a bare `node:20-slim`. Compose lives outside
this repository, beside the machine's other services.

```
npm run build && docker restart appstore
```

**After any `npm install`, run `npm run rebuild:native` before building.**
`better-sqlite3` is a compiled binary and npm builds it against *this* host —
Ubuntu 24.04, glibc 2.39 — while the container is Debian bookworm on glibc
2.36, so the freshly installed module loads here and fails to load there, and
only there. `rebuild:native` compiles it inside a `node:20-slim` instead; the
result needs nothing newer than glibc 2.34 and works in both places. There is
no image build to catch this: the host's `node_modules` *is* what runs in the
container.

The library is mounted at `/store` (`STORE_ROOT=/store`), writable since the
importer landed, and the container runs as uid 1000 so imported files keep the
same ownership as the rest of the tree. A compose change — a volume, or
`STORE_ADMIN_TOKEN` in the `.env` beside it — needs
`docker compose up -d` from the compose dir instead of a restart.

### The scheduled jobs

There is no scheduler in the app. Three host timers post into it instead —
`appstore-sync.timer` every 30 min, `appstore-scan.timer` every 15 min and
`appstore-sources.timer` every 6 h — all running `scripts/cron.sh`, which reads
`STORE_ADMIN_TOKEN` out of the compose `.env` so rotating it is one edit. Units
and installation in `scripts/systemd/`; follow a run with
`journalctl -u appstore-sync -f`.

## What is deliberately missing

Sign-in and per-user storage are both answered. What is left:

- **Share.** Still a shape. Install on the detail page never was one — it is a
  link to the APK.
- **APKPure and the mod sites.** Play, GitHub and F-Droid are answered; the
  Cloudflare-gated sites elite-v2 reaches through curl-impersonate are not, and
  neither is the split-XAPK merge an APKPure download needs to be
  tap-installable.
- **Editorial metadata for an app Play does not list.** The review queue can
  now fill an app in from Play (below), but a build with no Play listing at all
  — a wrapper app, a fork, anything adult — still gets a name, a package id and
  a pinned signer, and the rest is hand-written into `meta/<slug>.json`. Note
  too that the manifest's `versionName` is the version, so two builds of one
  release — elitev3 kept Instagram Piko as `439.0.0.37.89-1` and `-3` — land as
  the same version and the second is a `duplicate` decision.
- **Reviews, ratings and the 18+ gate.** `rating` and `ratingCount` are read
  from meta and shown; nothing collects them.
- **Per-app update controls.** The source check is all-or-nothing from Manage;
  there is no "fetch just this one" on an app's own page.
