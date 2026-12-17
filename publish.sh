#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v gh >/dev/null; then
  if command -v brew >/dev/null; then brew install gh; else echo 'Install GitHub CLI from https://cli.github.com then rerun bash publish.sh'; exit 1; fi
fi
gh auth status --hostname github.com >/dev/null 2>&1 || gh auth login -h github.com -p https -w
owner=anant895766-coder
repo=$owner/PULSE
[[ "$(gh api user --jq .login)" == "$owner" ]] || { echo "Switch gh to $owner before publishing."; exit 1; }
if [[ ! -d .git ]]; then git init -b main; fi
if git remote get-url origin >/dev/null 2>&1; then
 case "$(git remote get-url origin)" in "https://github.com/$repo"|"https://github.com/$repo.git"|"git@github.com:$repo.git") ;; *) echo 'Unexpected origin. Stopping.'; exit 1;; esac
fi
git add .gitignore .nvmrc README.md LICENSE benchmark.txt package.json package-lock.json local.mjs launch.cjs build.mjs test.mjs worker/index.js api/events-rpc.mjs 'api/[...route].mjs' lib/auth.mjs drizzle/0000_events.sql drizzle/0001_auth_conversations.sql vercel.json wrangler.jsonc publish.sh
git diff --cached --quiet || git -c user.name="$owner" -c user.email="$(gh api user --jq .id)+$owner@users.noreply.github.com" commit -m 'Add Pulse event analytics with MCP and Vercel support'
if ! gh repo view "$repo" >/dev/null 2>&1; then gh repo create "$repo" --private; fi
git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$repo.git"
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push -u origin HEAD:main
url="https://vercel.com/new/import?s=https%3A%2F%2Fgithub.com%2F$repo"
echo "$url"
if command -v open >/dev/null; then open "$url"; fi
