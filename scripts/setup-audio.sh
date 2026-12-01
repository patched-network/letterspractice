#!/usr/bin/env bash
# setup-audio.sh — put the app's recorded audio in public/audio/ (runs before `yarn dev`).
#
# The recordings live in their own repo (CC BY-NC 4.0), pinned in audio.json
# (repo, tag, commit). This clones that tag once into a cache and copies it into
# public/audio/ (gitignored): from v2 on, voices/<v>/{words,arpa,phonemes}/ plus
# voices.json (see src/audio/voice.ts); in v1, words/, phonemes/ and arpa/.
#
#   AUDIO_SOURCE=/path/to/checkout ./scripts/setup-audio.sh   # copy from a local checkout instead
#   AUDIO_REQUIRED=1 ./scripts/setup-audio.sh                 # fail, don't warn, if audio can't be set up
#   AUDIO_FORCE=1 ./scripts/setup-audio.sh                    # recopy even if public/audio is current
#
# "Current": public/audio/.pack-commit names the commit audio.json pins. A pin
# change replaces a copy made from the repo. A copy made from AUDIO_SOURCE, or
# before the marker existed, has none: kept if it has the v2 layout (voices/),
# replaced if it's a v1 copy (words/ etc. only).
#
# Without audio the app still runs, silently, so by default failures only warn.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PUBLIC_AUDIO="$ROOT/public/audio"
DIRS=(voices words phonemes arpa)
MARKER="$PUBLIC_AUDIO/.pack-commit"

fail() {
  echo "⚠️  setup-audio: $1" >&2
  echo "   The app will run without sound. See README § Audio." >&2
  [ -n "${AUDIO_REQUIRED:-}" ] && exit 1
  exit 0
}

read -r REPO REF COMMIT < <(node -e '
  const a = require(process.argv[1]);
  console.log(a.repo, a.ref, a.commit);' "$ROOT/audio.json")

if [ -z "${AUDIO_FORCE:-}" ] && [ -n "$(find "$PUBLIC_AUDIO" -name '*.mp3' -print -quit 2>/dev/null)" ]; then
  HAVE="$(cat "$MARKER" 2>/dev/null || true)"
  # An unmarked copy without voices/ is a v1 pack (pre-marker): replace it.
  if [ -n "${AUDIO_SOURCE:-}" ] || [ "$HAVE" = "$COMMIT" ] || { [ -z "$HAVE" ] && [ -d "$PUBLIC_AUDIO/voices" ]; }; then
    echo "✅ Audio present in public/audio/ ($(find "$PUBLIC_AUDIO" -name '*.mp3' | wc -l) mp3)"
    [ -z "$HAVE" ] && [ -z "${AUDIO_SOURCE:-}" ] &&
      echo "   (unversioned copy: if sound is missing, AUDIO_FORCE=1 refetches $REF)"
    exit 0
  fi
  echo "🔄 public/audio/ is pack ${HAVE:-v1 (unversioned)}; audio.json pins $COMMIT ($REF)"
fi

if [ -n "${AUDIO_SOURCE:-}" ]; then
  SRC="$AUDIO_SOURCE"
  [ -d "$SRC/voices" ] || [ -d "$SRC/words" ] || fail "AUDIO_SOURCE=$SRC has no voices/ or words/ directory"
else
  SRC="${XDG_CACHE_HOME:-$HOME/.cache}/letterspractice-audio/$REF"
  if [ "$(git -C "$SRC" rev-parse HEAD 2>/dev/null)" != "$COMMIT" ]; then
    echo "📥 Fetching audio $REF from $REPO ..."
    rm -rf "$SRC"
    mkdir -p "$(dirname "$SRC")"
    GIT_TERMINAL_PROMPT=0 git clone -q --depth 1 --branch "$REF" "$REPO" "$SRC" 2>/dev/null \
      || fail "couldn't clone $REPO at $REF (offline, or no access while the repo is private)"
    ACTUAL="$(git -C "$SRC" rev-parse HEAD)"
    if [ "$ACTUAL" != "$COMMIT" ]; then
      rm -rf "$SRC"
      fail "$REF is $ACTUAL, but audio.json pins $COMMIT"
    fi
  fi
fi

mkdir -p "$PUBLIC_AUDIO"
for d in "${DIRS[@]}"; do
  rm -rf "${PUBLIC_AUDIO:?}/$d"   # no stale files from an older pack
  if [ -d "$SRC/$d" ]; then cp -r "$SRC/$d" "$PUBLIC_AUDIO/"; fi
done
rm -f "$PUBLIC_AUDIO/voices.json" "$MARKER"
if [ -f "$SRC/voices.json" ]; then cp "$SRC/voices.json" "$PUBLIC_AUDIO/"; fi
# Only a copy of the pinned repo commit is versioned; AUDIO_SOURCE is whatever's checked out.
[ -z "${AUDIO_SOURCE:-}" ] && echo "$COMMIT" > "$MARKER"
echo "✅ Audio set up: $(find "$PUBLIC_AUDIO" -name '*.mp3' | wc -l) mp3 in public/audio/"
