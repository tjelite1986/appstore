#!/usr/bin/env bash
#
# Re-sign the builds of `storeSigned` listings with the store's own key —
# one key per package id.
#
# Why, and how the work is split with the app, is in lib/store-signing.ts. In
# short: the app says which files still carry a modder's key and holds them
# back until they do not; this script holds the key, signs, and puts the
# signed copy where the original was. Same split as fdroid-sign.sh, for the
# same reason — a signing key does not belong inside the container.
#
# Per file:
#   1. make the package's key if it has none yet (an alias in the keystore)
#   2. sign a copy beside it (a dot name, so nothing lists it as a build) —
#      from the served file, or from its original when the served copy
#      already carries an older store signature
#   3. check the copy verifies and carries that package's certificate
#   4. hard-link the original into _originals/<slug>/<version>/ — kept, never
#      deleted, so turning the setting off can still give it back
#   5. rename the copy over the served file, which is atomic on one filesystem
#
# Files of listings switched off that carry a store signature are put back to
# their original the same way (a link renamed over the served file).
#
# The signed file gets the original's modification time plus one second. The
# catalog dates a version from its files, so a re-sign must not make an old
# build look new — and the APK facts cache is keyed on size and mtime, so the
# second is what guarantees the new signer is read even in the unlikely case
# the size came out identical.
#
# The keystore lives in _state/apk-signing/, beside its password, and must
# stay out of any backup of the library the way _state/fdroid/ does. Losing it
# costs every phone one more uninstall per app; there is no way to move
# installed apps to a new key. One alias per package id, derived from the id
# (PKCS12 folds alias case, package ids do not); signers.json maps each id to
# its certificate for the app to read. Why not one key for all: two apps with
# one certificate share signature-level permissions — see
# lib/store-signing.ts. The first version's shared key (alias `store`) stays
# in the keystore, unused; its fingerprint stays in signer.sha256 so the app
# can recognise and replace what it signed.
#
# Called by appstore-resign.timer, and first thing by fdroid-sign.sh so an
# index is never built while a file is still waiting. By hand:
#     scripts/apk-resign.sh

set -euo pipefail

CURL=/usr/bin/curl
JQ=/usr/bin/jq
KEYTOOL=/usr/bin/keytool
SHA256SUM=/usr/bin/sha256sum
FLOCK=/usr/bin/flock

CONFIG="${APPSTORE_CRON_ENV:-$(dirname "${BASH_SOURCE[0]}")/cron.env}"
if [ -r "$CONFIG" ]; then
  # shellcheck disable=SC1090  # a per-machine file, by definition not in the repo
  . "$CONFIG"
fi

BASE="${APPSTORE_URL:-https://store.example.com}"
ENV_FILE="${APPSTORE_ENV:-/srv/compose/appstore/.env}"
ROOT="${APPSTORE_STORE_ROOT:-}"
# From the Android SDK's build-tools: a jar behind a shell wrapper, so it runs
# wherever the JDK does, arm64 included.
APKSIGNER="${APPSTORE_APKSIGNER:-$(command -v apksigner || true)}"

# 10000 days, as for the repository key: an expired key would leave no way to
# sign an update that installs over what phones already hold.
KEY_VALIDITY=10000

die() { echo "appstore-resign: $*" >&2; exit 1; }
say() { echo "appstore-resign: $*"; }

for tool in "$CURL" "$JQ" "$KEYTOOL" "$SHA256SUM" "$FLOCK"; do
  [ -x "$tool" ] || die "missing $tool"
done
[ -n "$APKSIGNER" ] && [ -x "$APKSIGNER" ] \
  || die "apksigner not found — set APPSTORE_APKSIGNER in cron.env (Android SDK build-tools)"

[ -n "$ROOT" ] || die "APPSTORE_STORE_ROOT is not set (see cron.env.example)"
[ -d "$ROOT" ] || die "no library at $ROOT"
[ -r "$ENV_FILE" ] || die "no env file at $ENV_FILE"
TOKEN=$(sed -n 's/^STORE_ADMIN_TOKEN=//p' "$ENV_FILE" | head -1)
[ -n "$TOKEN" ] || die "STORE_ADMIN_TOKEN is empty in $ENV_FILE"

STATE="$ROOT/_state/apk-signing"
KEYSTORE="$STATE/keystore.p12"
PASSFILE="$STATE/keystore.pass"
KEYS_FILE="$STATE/signers.json"
mkdir -p "$STATE"
chmod 700 "$STATE"

# The timer and fdroid-sign.sh can both start a run; two runs signing the
# same file would race on the rename and on the original's link.
exec 9>"$STATE/.lock"
"$FLOCK" -w 600 9 || die "another run still holds the lock after 10 minutes"

# ------------------------------------------------------------------ the keys

if [ ! -f "$PASSFILE" ]; then
  [ ! -f "$KEYSTORE" ] || die "keystore at $KEYSTORE but no password beside it"
  say "no keystore yet — making one in $STATE"
  # A bounded read, not `tr </dev/urandom | head` — see fdroid-sign.sh.
  RAW=$(LC_ALL=C tr -dc 'A-Za-z0-9' < <(head -c 512 /dev/urandom))
  [ ${#RAW} -ge 40 ] || die "could not read enough randomness for a password"
  ( umask 077; printf '%s\n' "${RAW:0:40}" > "$PASSFILE" )
fi
PASS=$(cat "$PASSFILE")
[ -f "$KEYS_FILE" ] || { echo '{}' > "$KEYS_FILE.tmp"; chmod 644 "$KEYS_FILE.tmp"; mv "$KEYS_FILE.tmp" "$KEYS_FILE"; }
"$JQ" -e 'type == "object"' "$KEYS_FILE" >/dev/null || die "$KEYS_FILE is not a JSON object — left as it is"

alias_for() { printf 'p%s' "$(printf '%s' "$1" | "$SHA256SUM" | cut -c1-32)"; }

# The form extractSignerSha256 reads out of an APK: SHA-256 of the DER
# certificate, lower-case hex. Read from the keystore, so signers.json can
# only describe a key that exists.
fingerprint_of() {
  "$KEYTOOL" -exportcert -keystore "$KEYSTORE" -storetype PKCS12 \
    -storepass "$PASS" -alias "$1" 2>/dev/null \
    | "$SHA256SUM" | cut -d' ' -f1
}

# Prints the package's fingerprint, making its key first if it has none.
key_for() {
  local pkg=$1 alias fp
  alias=$(alias_for "$pkg")
  if [ ! -f "$KEYSTORE" ] || ! "$KEYTOOL" -list -keystore "$KEYSTORE" -storetype PKCS12 \
         -storepass "$PASS" -alias "$alias" >/dev/null 2>&1; then
    # 10000 days, as for the repository key: an expired key would leave no
    # way to sign an update that installs over what phones already hold.
    "$KEYTOOL" -genkeypair \
      -keystore "$KEYSTORE" -storetype PKCS12 \
      -storepass "$PASS" -keypass "$PASS" \
      -alias "$alias" -keyalg RSA -keysize 4096 \
      -validity 10000 \
      -dname "CN=$pkg, OU=apps, O=App Store" >/dev/null || return 1
    chmod 600 "$KEYSTORE"
    say "made a key for $pkg" >&2
  fi
  fp=$(fingerprint_of "$alias")
  [ ${#fp} -eq 64 ] || return 1
  if [ "$("$JQ" -r --arg p "$pkg" '.[$p] // ""' "$KEYS_FILE")" != "$fp" ]; then
    "$JQ" --arg p "$pkg" --arg f "$fp" '.[$p] = $f' "$KEYS_FILE" > "$KEYS_FILE.tmp" || return 1
    chmod 644 "$KEYS_FILE.tmp"
    mv "$KEYS_FILE.tmp" "$KEYS_FILE" || return 1
  fi
  printf '%s' "$fp"
}

# --------------------------------------------------------------- the files

LIST=$("$CURL" -sS -H "x-store-admin-token: $TOKEN" -w $'\n%{http_code}' \
         --max-time 600 "$BASE/api/store-signing") || die "GET /api/store-signing: curl failed"
CODE=${LIST##*$'\n'}
LIST=${LIST%$'\n'*}
[ "$CODE" = "200" ] || die "GET /api/store-signing: HTTP $CODE — ${LIST:0:300}"

# Refused files are the app's verdict, held back on the shelf; said here so
# the journal shows them, not counted as failures of this run.
while IFS= read -r line; do say "not signing $line"; done \
  < <("$JQ" -r '.refused[]? | "\(.slug)/\(.version)/\(.file): \(.reason)"' <<<"$LIST")

COUNT=$("$JQ" '(.files | length) + (.restore | length)' <<<"$LIST")
[ "$COUNT" -gt 0 ] || exit 0
say "$("$JQ" '.files | length' <<<"$LIST") file(s) to sign, $("$JQ" '.restore | length' <<<"$LIST") to put back"

# A path from the app is joined to the library root, so it has to stay inside
# it: no absolute paths and no `..` segment, whatever the app said.
inside() { [[ "$1" != /* && "/$1/" != */../* ]]; }
# A package id as Android allows it; it becomes a certificate's CN.
valid_pkg() { [[ "$1" =~ ^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$ ]]; }

signed=0
restored=0
failed=0
while IFS=$'\t' read -r rel source_rel want_sha orig_rel pkg link; do
  if ! inside "$rel" || ! inside "$source_rel" || ! inside "$orig_rel"; then
    say "refusing a path outside the library: $rel"; failed=$((failed + 1)); continue
  fi
  if ! valid_pkg "$pkg"; then
    say "$rel: refusing package id '$pkg'"; failed=$((failed + 1)); continue
  fi
  src="$ROOT/$rel"
  from="$ROOT/$source_rel"
  [ -f "$src" ] || { say "$rel: gone before it could be signed"; continue; }
  [ -f "$from" ] || { say "$rel: nothing to sign at $source_rel"; failed=$((failed + 1)); continue; }

  fp=$(key_for "$pkg") || { say "$rel: could not make or read the key for $pkg"; failed=$((failed + 1)); continue; }

  dir=$(dirname "$src")
  tmp="$dir/.$(basename "$src").resign-$$"
  copy="$dir/.$(basename "$src").source-$$"
  rm -f "$tmp" "$tmp.idsig" "$copy"

  # The app checked one file's package and signer and sent its hash. Sign a
  # private copy, and only if it is still those bytes — a file replaced since
  # (an import under the same name) is left for the next run to judge.
  cp -p --reflink=auto "$from" "$copy"
  have_sha=$("$SHA256SUM" "$copy" | cut -d' ' -f1)
  if [ "$have_sha" != "$want_sha" ]; then
    say "$rel: $source_rel changed since the app checked it — left for the next run"
    rm -f "$copy"; continue
  fi

  # No --key-pass: given the same file as --ks-pass, apksigner reads the key
  # password from its *second* line, and this file has one. A PKCS12 entry is
  # locked with the keystore's password, which apksigner tries by default.
  if ! "$APKSIGNER" sign \
        --ks "$KEYSTORE" --ks-type PKCS12 --ks-key-alias "$(alias_for "$pkg")" \
        --ks-pass "file:$PASSFILE" \
        --v4-signing-enabled false \
        --out "$tmp" "$copy" >/dev/null 2>"$tmp.err"; then
    # The first line says what went wrong; the rest is a Java stack trace.
    say "$rel: apksigner refused it — $(grep -v '^[[:space:]]*at ' "$tmp.err" | head -c 300 | tr '\n' ' ')"
    rm -f "$tmp" "$tmp.err" "$copy"; failed=$((failed + 1)); continue
  fi
  rm -f "$tmp.err"

  # The certificate the copy actually carries, not the one asked for.
  got=$("$APKSIGNER" verify --print-certs "$tmp" 2>/dev/null \
          | sed -n 's/^Signer #1 certificate SHA-256 digest: //p' | head -1)
  if [ "$got" != "$fp" ]; then
    say "$rel: signed copy does not verify with the key of $pkg (${got:-no signer})"
    rm -f "$tmp" "$copy"; failed=$((failed + 1)); continue
  fi

  if [ "$link" = "true" ]; then
    # Never over an earlier original: a second build under the same name gets
    # a numbered link beside the first. A served file that *is* the original
    # (put back earlier, a link to the same inode) needs no second link. The
    # link is to the checked copy — the bytes that were signed.
    orig="$ROOT/$orig_rel"
    mkdir -p "$(dirname "$orig")"
    if ! [ "$src" -ef "$orig" ]; then
      n=1
      while [ -e "$orig" ]; do
        orig="$ROOT/${orig_rel%.*}-$n.${orig_rel##*.}"
        n=$((n + 1))
      done
      ln "$copy" "$orig"
    fi
  fi

  mtime=$(stat -c %Y "$src")
  touch -d "@$((mtime + 1))" "$tmp"
  mv -f "$tmp" "$src"
  rm -f "$copy"
  signed=$((signed + 1))
  say "$rel: signed with the key of $pkg (original in ${orig_rel})"
done < <("$JQ" -r '.files[] | [.path, .source, .sourceSha256, .original, .packageName, (.linkOriginal | tostring)] | @tsv' <<<"$LIST")

while IFS=$'\t' read -r rel orig_rel; do
  if ! inside "$rel" || ! inside "$orig_rel"; then
    say "refusing a path outside the library: $rel"; failed=$((failed + 1)); continue
  fi
  src="$ROOT/$rel"
  orig="$ROOT/$orig_rel"
  [ -f "$src" ] && [ -f "$orig" ] || { say "$rel: no original to put back"; failed=$((failed + 1)); continue; }
  tmp="$(dirname "$src")/.$(basename "$src").restore-$$"
  rm -f "$tmp"
  # A link, so the original stays in _originals/ as well; the store-signed
  # copy is dropped — it can be made again from the original at any time.
  ln "$orig" "$tmp"
  mv -f "$tmp" "$src"
  restored=$((restored + 1))
  say "$rel: put back to the original (store signing is off for it)"
done < <("$JQ" -r '.restore[] | [.path, .original] | @tsv' <<<"$LIST")

# Drop the catalog cache so sizes and signers are read now. A failure here is
# not a failure of the signing: the cache expires on its own within seconds.
"$CURL" -sS -X POST -H "x-store-admin-token: $TOKEN" --max-time 30 \
  "$BASE/api/store-signing" >/dev/null || say "could not tell the app to re-read the catalog"

say "done: $signed signed, $restored put back, $failed failed"
[ "$failed" -eq 0 ] || exit 1
