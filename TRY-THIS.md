# Try this first

Ten clicks that exercise every part of Haidar Hub. Sign in with a token that has the `repo` scope
(and `delete_repo` if you want to delete repositories). Work on a scratch repository for the first pass.

1. **Create a repository** — Repositories → New repository. Leave "Add a README" ticked so it starts with a commit.
2. **Create a file** — open the repo → Add file → Create new file → `notes/first.md` → type a line → Commit changes.
3. **Edit a file** — click `notes/first.md` in the list, change a line, press Commit changes. The commit shows up under Commits.
4. **Copy a file** — in the editor, press Copy. The whole file goes to the clipboard.
5. **Download a file** — hover a file row and click the download icon.
6. **Upload a folder or a ZIP** — drop it anywhere on the page (or Upload tab → Choose folder) → pick Merge or
   Replace → Commit files. Merge only touches the files you upload; Replace also deletes the others in the folder.
7. **Extract a ZIP already in the repo** — hover the `.zip` row and press the extract button. It unpacks into a
   folder named after the archive in one commit; the toast offers to rename that folder.
8. **Rename or move** — hover a file row → pencil icon → the row turns into an input → type the new path → Enter.
   Escape cancels. The history stays.
9. **Branches** — the branch button next to the file list → Create branch. Switch back and forth; the file list follows the branch.
10. **Issues** — Issues tab → New issue → open it → write a comment → Close issue.

Then try the rest: star a repository, Download ZIP (whole branch), Repository settings (rename or change
visibility), Search, the command palette (Ctrl or Cmd + K), and the per-file History button in the editor.

## Things worth knowing

- The token lives in this browser's localStorage and is sent only to `api.github.com`. Sign out to remove it.
- Every change is one commit. Nothing is force-pushed, so anything you do here can be reverted on GitHub.
- Files over 25 MB are skipped when uploading or downloading the whole repository; the ZIP extractor accepts
  archives up to 120 MB and single files up to 50 MB inside them.
- Code search uses GitHub's search API and needs a token that can read the repository. File-name search always works.
- Deleting a repository needs the `delete_repo` scope and cannot be undone from this page.
