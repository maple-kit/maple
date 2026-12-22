---
"@maple-kit/core": minor
---

A `namedPaths` group can name npm packages: `{ shared: { packages: ["@acme/ui"] } }`. A group is a list of repository globs, or `{ files, packages }`; `packages` takes exact names and never globs inside a package, and a `files` glob never matches a file in `node_modules`. A named package's compiled `.js`, `.mjs` and `.jsx` files are tagged on `jsx`, `jsxs`, `jsxDEV` and `createElement` calls from React. `isTaggable` takes the tagger options, and `packageNames` no longer takes a root. The Vite plugin excludes named packages from `optimizeDeps`, and `withMaple` adds Turbopack and webpack rules for them. Other dependencies stay untouched.
