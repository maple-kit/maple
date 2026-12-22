---
"@maple-kit/core": minor
---

`namedPaths` can name a package in `node_modules` (`"@acme/ui/**"`). Its compiled `.js`, `.mjs` and `.jsx` files are tagged on `jsx`, `jsxs`, `jsxDEV` and `createElement` calls from React. `isTaggable` takes the tagger options. The Vite plugin excludes named packages from `optimizeDeps`, and `withMaple` adds Turbopack and webpack rules for them. Other dependencies stay untouched.
