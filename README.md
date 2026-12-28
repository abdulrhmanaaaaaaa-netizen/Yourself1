# Haidar Hub

A GitHub toolbox that runs entirely in the browser. One static folder, no build step, no server, no
environment variables. Your personal access token stays in this browser and is sent to nothing but
`api.github.com`.

## What it does

- **Sign in** with a classic token (`repo` scope, plus `delete_repo` to delete repositories) or a fine-grained
  token with *Contents: Read and write*. Shows the login, the token's scopes and the remaining API quota.
- **Repositories**: list, filter, create, star, rename, change visibility, delete (typed confirmation).
- **Files**: browse folders with breadcrumbs, filter, open, edit and commit, copy a whole file, download a file,
  preview images and PDFs, create a file or a nested folder, rename or move a file or folder right in the row
  (click the pencil, type, Enter), delete a file or a whole folder in one click.
- **Upload**: files, a whole folder, or a ZIP archive, in one commit. Drop them anywhere on the page, or use the
  Upload tab. Choose **Merge** (only touch what you upload) or **Replace** (also delete the other files in the
  target folder). Progress lists every file as it goes up.
- **Extract** a ZIP that is already in the repository with one click: it unpacks into a folder named after the
  archive, next to it, in a single commit. Rename that folder from the toast if you want to.
- **Download** the whole branch as a ZIP, built in the page.
- **Branches**: list, create, switch.
- **Commits**: branch history with per-commit file changes, plus per-file history from the editor.
- **Issues**: list open/closed, open a new issue, comment, close or reopen.
- **Search** inside the repository by content or by file name.
- **Command palette** on Ctrl/Cmd + K: every action plus every file in the branch.
- **Editor** with line numbers, syntax highlighting for js/ts/json/html/css/md/py/yml/sh, Tab indent and
  scroll sync.
- **Light and dark**, following the system by default with a manual toggle.

## Files

```
index.html          the app shell
styles.css          GitHub Primer values, light and dark
app.js              UI logic
github.js           GitHub REST wrapper
editor.js           editor with highlighting
zip.js              ZIP reader and writer (no libraries)
assets/             logo mark, lockup, favicon, apple-touch icon, social image
TRY-THIS.md         ten clicks to try after signing in
README.md           this file
```

## Deploy

Any static host works, because there is no build step and no server.

**Vercel**: vercel.com/new → import the repository → framework preset "Other", no build command, output
directory the root → Deploy. No environment variables.

**GitHub Pages**: Settings → Pages → Deploy from a branch → `main` and `/ (root)`.

**Anywhere else**: upload these files as they are. `index.html` must stay at the root so the relative paths
(`styles.css`, `assets/…`, `og.png`) resolve.

Opening `index.html` straight from disk also works for browsing, but sign-in and every API call need an
`https` or `localhost` origin.

## Limits and behaviour

- One commit per change, built from Git blobs, trees and a single commit object. Nothing is force-pushed, so
  every change can be reverted on GitHub.
- Reversible actions (rename, move, delete a file or folder, extract) confirm in one click and report in a toast;
  only deleting a whole repository asks you to type its name.
- Uploading or downloading the whole repository skips files over 25 MB. The ZIP extractor accepts archives up
  to 120 MB, with single files up to 50 MB inside them.
- Password-protected ZIPs are reported and skipped rather than half-extracted.
- Rate limits: the header shows the remaining hourly quota, and a banner appears under 100 requests.
- Failures keep the UI usable: the dialog or the upload panel stays open with the reason, uploads keep their
  staged files and offer a retry, and a rejected token signs you out with a clear message.

## Token

The sign-in screen links straight to a classic token with every scope this site can use already ticked:

https://github.com/settings/tokens/new?scopes=repo,workflow,write:packages,admin:repo_hook,admin:org,delete_repo,user,gist&description=Haidar+Hub

- `repo` — read and write repositories, files, commits, branches, issues, stars
- `delete_repo` — delete a repository (only used by that one button)
- `workflow`, `write:packages`, `admin:repo_hook`, `admin:org`, `user`, `gist` — everything else the toolbox may touch

Fine-grained tokens work too: https://github.com/settings/tokens?type=beta — set **Contents**, **Issues**,
**Administration** and **Metadata** to read and write on the repositories you want to manage.

The token is powerful by design. Use **Sign out** on a shared device, and revoke the token on GitHub if it
ever leaks.
