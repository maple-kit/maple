---
"@maple-kit/core": minor
"@maple-kit/ui": minor
---

Outline named-path groups on the page. A bare `d`, or the **Outline named paths** switch in the island's settings, outlines every element carrying `data-maple-path` in a colour per group, with a chip counting each group; the colour follows from the sorted group names. The `outlinePaths` prop, `?maple-paths=on|off` and a remembered per-origin choice set it. `@maple-kit/core/client` adds `outlinePaths` to `ClientState` and `MapleConfig`, `setOutlinePaths`, `togglesNamedPaths`, `NAMED_PATHS_SHORTCUT` and `outlineNamedPaths`; `@maple-kit/core/tagger` exports `PATH_ATTRIBUTE`. `@maple-kit/ui` adds `Maple.NamedPaths` (`@maple-kit/ui/marks`), included in `<Maple>`; its chip loads on demand.
