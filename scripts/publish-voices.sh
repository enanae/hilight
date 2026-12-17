#!/usr/bin/env bash
# Put HiLight's built-in voices online: two GitHub Pages sites, hilight-voices (Piper) and hilight-voices-2
# (Supertonic), each under Pages' 1 GB per site and 100 MB per file. Run from the repository's folder, on a computer
# signed in to GitHub with `gh`:
#
#   bash scripts/publish-voices.sh [folder]      (default folder: ~/hilight-voices)
#
# It downloads and checks the voices (scripts/fetch-voices.mjs), adds the Supertonic model's own licence, creates
# each repository if it is missing (public, as Pages needs), pushes the files and turns Pages on. At the end it prints
# the VITE_VOICES line for .env.production. Running it again pushes what changed.
set -euo pipefail

WORK="${1:-$HOME/hilight-voices}"
OWNER="$(gh api user --jq .login)"
SITES=(hilight-voices hilight-voices-2)

node scripts/fetch-voices.mjs --out "$WORK"

# The sherpa-onnx archive carries Supertone's code licence (MIT) only; the model's licence (OpenRAIL-M, with its use
# restrictions) has to travel with the model.
curl -fsSL https://huggingface.co/supertone-oss-archive/supertonic-3/raw/main/LICENSE -o "$WORK/site-2/supertonic-3/MODEL_LICENSE"

for i in "${!SITES[@]}"; do
  name="${SITES[$i]}"
  site="$WORK/site-$((i + 1))"
  gh repo view "$OWNER/$name" >/dev/null 2>&1 || gh repo create "$OWNER/$name" --public --description "Voices for HiLight's Listen, served by GitHub Pages"
  touch "$site/.nojekyll"
  printf '# %s\n\nVoices that HiLight (https://github.com/%s/hilight) downloads when a reader asks for one. Each voice keeps its licence in its own folder (MODEL_CARD, LICENSE or MODEL_LICENSE). Written by scripts/publish-voices.sh.\n' "$name" "$OWNER" >"$site/README.md"
  (
    cd "$site"
    [ -d .git ] || git init -q -b main
    git add -A
    git -c user.name="$OWNER" -c user.email="$OWNER@users.noreply.github.com" commit -q -m "Voices for HiLight" || true
    git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$OWNER/$name.git"
    git -c http.postBuffer=524288000 push -u origin main
  )
  gh api -X POST "repos/$OWNER/$name/pages" -f 'source[branch]=main' -f 'source[path]=/' >/dev/null 2>&1 || true
  echo "Pushed $name ($(du -sh "$site" | cut -f1))."
done

echo
echo "When both sites answer (a few minutes), put this line in .env.production:"
echo "VITE_VOICES=https://$OWNER.github.io/${SITES[0]}/,https://$OWNER.github.io/${SITES[1]}/"
