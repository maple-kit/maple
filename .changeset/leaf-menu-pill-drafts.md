---
"@maple-kit/ui": minor
---

A leaf opens a context menu (right-click, or the context-menu key or Shift+F10) with Copy comment and, for the author where the store can delete, Delete comment with a confirmation; the open card gets both too. Unpublished drafts show beside the pill as "N drafts unpublished" with a Publish on it (`Maple.IslandDrafts`), and the pill's text follows the filter ("2 drafts", "1 resolved"). Solo mode, which `solo` turns on by default under `NODE_ENV=development`, shows no draft state: no draft count, filter, import or download, and one Save in the composer. `triggerLabel` now takes the label it announces rather than a count, and `useSavedDrafts` is empty in solo mode.
