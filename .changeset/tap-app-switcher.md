---
"@maple-kit/core": patch
---

A quick Cmd+Tab to another app no longer starts a comment, and a quick Cmd+Shift+Tab no longer closes Maple. macOS keeps the Tab from the page, so the switch arrived as a clean tap of the modifier. A tap now waits `TAP_SETTLE_MS` (100 ms) before it acts, and is dropped if the window loses focus or the page is hidden in that time. `@maple-kit/core/client` exports `TAP_SETTLE_MS`.
