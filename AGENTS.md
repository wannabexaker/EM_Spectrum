<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Local-only files (`.scratch/`)
`.scratch/` is this project's only private folder: local-only working files (plans, notes, logs, backups, rescued files, local config). It is git-ignored; `.scratch/README.md` is the index. Never copy its contents into tracked files. A file goes in `docs/` only if it is presentable, because `docs/` is published.
