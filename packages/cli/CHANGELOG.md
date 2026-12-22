# @maple-kit/cli

## 0.26.0

### Patch Changes

- Updated dependencies [2fb84fa]
- Updated dependencies [e5a71eb]
- Updated dependencies [995fa01]
  - @maple-kit/core@0.26.0
  - @maple-kit/ui@0.26.0
  - @maple-kit/lint@0.3.8

## 0.25.0

### Minor Changes

- 0ec2224: `maple connectors` lists the new optional store method `remove`.

### Patch Changes

- Updated dependencies [0ec2224]
- Updated dependencies [0ec2224]
- Updated dependencies [e4d1d46]
- Updated dependencies [4097424]
  - @maple-kit/core@0.25.0
  - @maple-kit/ui@0.25.0
  - @maple-kit/lint@0.3.7

## 0.24.0

### Patch Changes

- Updated dependencies [869106f]
- Updated dependencies [a2c059b]
- Updated dependencies [ce60aab]
  - @maple-kit/core@0.24.0
  - @maple-kit/ui@0.24.0
  - @maple-kit/lint@0.3.6

## 0.23.0

### Patch Changes

- Updated dependencies [097255b]
- Updated dependencies [c1b07d1]
- Updated dependencies [a7aff9a]
- Updated dependencies [a68fdf9]
  - @maple-kit/ui@0.23.0
  - @maple-kit/core@0.23.0
  - @maple-kit/lint@0.3.5

## 0.22.0

### Minor Changes

- 2ff4c43: Add `maple setup preview mirrord [--write]`: it adds `feature.env.override` (`MAPLE_PREVIEW_KEY`, `MAPLE_PULL_REQUEST`, `MAPLE_BRANCH`, `MAPLE_REF`, `MAPLE_COMMIT`, templated from `-k` and GitHub Actions' own variables, so no workflow step is needed there) and steal mode to each preview config in `.mirrord/*.json` (a file named `*preview*`, or one with a top-level `key` or a `feature.preview` section), leaves values that are already set alone, lists the configs it skipped, and runs `mirrord verify-config --resolved` after a write when `mirrord` is installed, on a temp copy with a literal `key` when the file's own is missing or a template (on Windows it looks for `mirrord` with each `PATHEXT` extension).

### Patch Changes

- Updated dependencies [b47e689]
- Updated dependencies [3d10af4]
- Updated dependencies [8ac6240]
- Updated dependencies [217ebcf]
- Updated dependencies [925d52e]
- Updated dependencies [fc2da1a]
- Updated dependencies [07cdada]
- Updated dependencies [9f874c1]
- Updated dependencies [7c1e8c9]
- Updated dependencies [e9782ec]
- Updated dependencies [4565d27]
- Updated dependencies [ee35942]
- Updated dependencies [b34b849]
- Updated dependencies [e3a306d]
- Updated dependencies [5900e08]
- Updated dependencies [c9d78ea]
- Updated dependencies [8f0bf16]
- Updated dependencies [b6683d2]
  - @maple-kit/core@0.22.0
  - @maple-kit/ui@0.22.0
  - @maple-kit/lint@0.3.4

## 0.21.1

### Patch Changes

- Updated dependencies [cb5257e]
- Updated dependencies [7f19ff2]
  - @maple-kit/core@0.21.1
  - @maple-kit/lint@0.3.3
  - @maple-kit/ui@0.21.1

## 0.21.0

### Patch Changes

- 24bb434: `maple setup app` no longer tells you to turn "Expire user authorization tokens" off. Leaving it on is the recommended setup with `@maple-kit/core` 0.20.0 or later.
- Updated dependencies [957e8e7]
- Updated dependencies [bcc9ceb]
  - @maple-kit/core@0.21.0
  - @maple-kit/lint@0.3.2
  - @maple-kit/ui@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [6649e59]
- Updated dependencies [c6416c8]
  - @maple-kit/core@0.20.0
  - @maple-kit/ui@0.20.0
  - @maple-kit/lint@0.3.1

## 0.19.0

### Patch Changes

- Updated dependencies [a2a3713]
- Updated dependencies [b62f2a0]
- Updated dependencies [0a71dab]
- Updated dependencies [b62f2a0]
- Updated dependencies [83bffd2]
- Updated dependencies [0a71dab]
- Updated dependencies [0a71dab]
- Updated dependencies [6a49a8c]
- Updated dependencies [0e58cd2]
- Updated dependencies [b3a3f19]
- Updated dependencies [8dd91fe]
- Updated dependencies [c689f72]
- Updated dependencies [0a71dab]
- Updated dependencies [b3a3f19]
- Updated dependencies [b62f2a0]
- Updated dependencies [a2a3713]
- Updated dependencies [817ab18]
- Updated dependencies [aab18b6]
- Updated dependencies [0e75c79]
- Updated dependencies [b62f2a0]
- Updated dependencies [a2a3713]
- Updated dependencies [1c7e69a]
  - @maple-kit/ui@0.19.0
  - @maple-kit/core@0.19.0
  - @maple-kit/lint@0.3.0

## 0.18.0

### Minor Changes

- 5750a12: Add `maple lint` and `maple ci lint`, and export `runCiLint`. `maple lint` runs the rendered design lint against a preview and exits 1 on an error finding. `maple ci lint` also writes SARIF and publishes the `maple/design-lint` check run, reading its inputs from flags or the GitHub Actions environment; a preview that cannot be reached is neutral. Flags may now repeat (`FlagType` gains `"strings"`).

### Patch Changes

- Updated dependencies [5750a12]
  - @maple-kit/lint@0.2.0
  - @maple-kit/core@0.18.0
  - @maple-kit/ui@0.18.0

## 0.17.1

### Patch Changes

- d7a18bb: The npm page of every package now links https://maple-kit.org as its homepage. The repository link still opens the package's own folder.
- Updated dependencies [d7a18bb]
  - @maple-kit/core@0.17.1
  - @maple-kit/ui@0.17.1

## 0.17.0

### Patch Changes

- @maple-kit/core@0.17.0
  - @maple-kit/ui@0.17.0

## 0.16.0

### Minor Changes

- 94880d9: Add `maple review`: the overlay on a running app with nothing wired into it. It runs the app's `dev` script with the package manager its lockfile names (or attaches with `--port` or `--url`) and opens a local reverse proxy that injects the overlay into HTML, serves the SDK route itself and passes WebSockets through, so HMR keeps working. The page's Content-Security-Policy is relaxed only as far as the overlay needs (`script-src-elem`, `connect-src`, `img-src blob:`), reusing the page's nonce, and only on the proxied response. It stands down when the page already mounts Maple. With no store configured, comments go to the local file store under `.maple/<branch>/`; `MAPLE_STORE` and the forge variables choose otherwise, as for the MCP server. There is no `maple use` yet.

  `@maple-kit/cli` now depends on `@maple-kit/ui`, which builds the overlay as one script (`dist/standalone.iife.js`, React bundled in). `CommentAnchor` gains an optional `locatedBy` (`tagger` or `owner-stack`), and `@maple-kit/core/anchor` gains `installSourceLocator`, `createSourceLocator` and `locateSource`, which find the file and line of an element on an untagged page from React 19's owner stack and the dev server's source map. `resolveLocalPlace` also returns the branch it keyed by. The MCP context marks an owner-stack location as one to check.

  Nothing that existed changed.

- 6e998d1: Solo mode: a guest on a preview who cannot sign in can keep their comments on the machine that runs their agent. `maple solo <preview-url>` (and the new MCP tool `start_solo`) starts a bridge on `127.0.0.1` in front of the file store and prints `<preview-url>#maple-solo=<token>&maple-bridge=<address>`. The overlay reads the fragment as its script runs, removes it with `history.replaceState`, keeps the pairing in `localStorage` under the same guard as drafts, and posts comments and screenshots to the bridge as real comments in `.maple/<branch>/`. The bridge serves only requests that carry the token, from the paired origin, addressed to a loopback name. An unpaired overlay never requests localhost and shows one line offering `maple solo`. `docs/solo.md` has the design, including why solo cannot gate a merge.

  New: `startBridge` and `refusalFor` in `@maple-kit/core/local`; `capturePairing`, `forgetPairing`, `parsePairing`, `soloLink` in `@maple-kit/core/client`; `MapleClient.endSolo()` and `ClientState.solo`; `SoloOffer` in `@maple-kit/ui/island`; `start_solo` in `@maple-kit/mcp`.

  Breaking: `ClientState` has a new required `solo` field, and `MapleClient` a new required `endSolo` method, for anyone who implements either.

### Patch Changes

- Updated dependencies [191b4ab]
- Updated dependencies [94880d9]
- Updated dependencies [6e998d1]
  - @maple-kit/core@0.16.0
  - @maple-kit/ui@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies [797fc01]
- Updated dependencies [ba6c9c4]
- Updated dependencies [ad204b9]
- Updated dependencies [2a29886]
- Updated dependencies [1aac368]
- Updated dependencies [b8e0ad8]
- Updated dependencies [3ca2d5f]
- Updated dependencies [92158b6]
- Updated dependencies [3ca2d5f]
- Updated dependencies [3ca2d5f]
  - @maple-kit/core@0.15.0

## 0.14.1

### Patch Changes

- Updated dependencies [48ae76a]
- Updated dependencies [d1554a9]
  - @maple-kit/core@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [d1923ff]
  - @maple-kit/core@0.14.0

## 0.13.0

### Minor Changes

- 4d32330: Every command now accepts `--flag value` as well as `--flag=value`, so `maple setup app --owner acme` works as typed. Arguments are parsed by `node:util`'s `parseArgs` against a flag list each command declares, strictly.

  What broke:

  - An unknown flag, a string flag with no value, or a value given to a boolean flag is now an error, exit 1, that names the command's valid flags. Before, a typo was silently ignored.
  - `--json=false` and the like no longer switch a boolean flag off; leave the flag out instead.
  - `parseArgs(argv)` is now `parseArgs(argv, spec, { strict })`, taking the flags to accept, and throws `ArgsError` when strict. `isSet` is true only for a boolean flag that was given. `ArgsError`, `describeFlags`, `GLOBAL_FLAGS` and the `FlagSpec` and `FlagType` types are new exports.

### Patch Changes

- Updated dependencies [34cd66d]
- Updated dependencies [a5e0af6]
  - @maple-kit/core@0.13.0

## 0.12.1

### Patch Changes

- @maple-kit/core@0.12.1

## 0.12.0

### Minor Changes

- 72ae851: `maple setup` registers and wires Maple's GitHub Apps from the command line.
  `setup app --owner=<org>` prints the prefilled New GitHub App URL — the comment
  App with `pull_requests: write` alone, or the gate App with `checks: write`
  alone under `--gate` — followed by the steps a URL cannot set. `setup verify
--client-id=<Iv…>` checks that Device Flow is on. `setup ci` prints, or with
  `--write` writes, the `maple-action` gate workflow and the `gh api` ruleset
  command that requires `maple/visual-review`. Both permission sets are exported
  as `GITHUB_APP_PERMISSIONS`.

### Patch Changes

- @maple-kit/core@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [b7a0f25]
- Updated dependencies [2bf7ed3]
- Updated dependencies [b7a0f25]
- Updated dependencies [6ac8d9b]
- Updated dependencies [b7a0f25]
  - @maple-kit/core@0.11.0

## 0.10.0

### Minor Changes

- 5d832df: `maple mock plan "<sentence>" --url --route --calls` prints the recipe a
  preview's Maple route plans for a sentence, as the mock box's first chip would
  apply it, and exits 1 saying why when there is nothing to apply. It asks the
  route, so CI holds no model key. `maple mock` alone prints both subcommands'
  usage.
- 4b8e7c9: `maple mock schema <router.ts> [--export] [--out] [--superjson]` writes an
  OpenAPI document of a tRPC router's response types for Maple's route to serve
  as each call's shape, marked `x-maple-mock` so the route reads it untold. It
  wraps `@trpc/openapi@11.19.0-alpha`, an optional peer loaded only by this
  command.

  **Breaking:** `run()` returns a Promise.

### Patch Changes

- decec98: A mock plan sets flags and who the page is shown as. `MockPlanRequest` takes
  the page's `flags` (`{ key, type, variants? }`) and the host's `roles`, and
  `MockPlan` answers one `PlannedFlag` per flag and a `PlannedRole`. The route
  adds the roles from its own identity rules, drops a flag with no values, and
  keeps an answer to what was listed. `readPlan` carries named flags and a role
  on each suggestion, or as a suggestion of their own. The keyword planner reads
  them without ever taking a key from the sentence, `jevClassifier` asks for them
  in a second request so the state and calls are judged as before, the box sends
  the flags it saw and applies a layered chip, and `maple mock plan` prints them.
  `plannedFlag` and `flagValues` are exported from `@maple-kit/core/connectors`,
  and `memoryClassifier` takes `planFlags` and `planRole`.

  **Breaking:** `MockSuggestion.state` is optional, since a chip may name only a
  flag or a role, and `createMockPlanner` takes the route's mock schemas rather
  than a shapes lookup.

- Updated dependencies [0606059]
- Updated dependencies [4493ac7]
- Updated dependencies [2271457]
- Updated dependencies [5d832df]
- Updated dependencies [4b8e7c9]
- Updated dependencies [1cb2f6f]
- Updated dependencies [a02a975]
- Updated dependencies [b66c3c0]
- Updated dependencies [eccf75c]
- Updated dependencies [decec98]
- Updated dependencies [c597ef7]
- Updated dependencies [2abe3f0]
- Updated dependencies [78f0692]
- Updated dependencies [264e019]
- Updated dependencies [9591b2d]
- Updated dependencies [4acc6db]
- Updated dependencies [2abe3f0]
- Updated dependencies [4ae5179]
  - @maple-kit/core@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [9371621]
- Updated dependencies [8cfc7b5]
  - @maple-kit/core@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [999dfb6]
  - @maple-kit/core@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [42f6077]
- Updated dependencies [24adb84]
- Updated dependencies [9d3df1b]
- Updated dependencies [f2132fc]
- Updated dependencies [101dd3b]
  - @maple-kit/core@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [18643c0]
  - @maple-kit/core@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [f86a5c9]
- Updated dependencies [45a07cc]
- Updated dependencies [f86a5c9]
- Updated dependencies [4b922ba]
- Updated dependencies [bdffcc5]
- Updated dependencies [6e694c2]
  - @maple-kit/core@0.5.0

## 0.4.0

### Patch Changes

- 64eabf6: A sixth connector kind: `ClassifierConnector`, for judging a comment as it is
  written.

  `score` and `classify` are both optional, so a backend that can only do one is
  used for that one, and `pillars` declares what it scores against. A score
  carries its distribution across the pillar's levels and a confidence, not just
  a level — a judgement that landed between two rungs has to be able to say so,
  or a surface renders a guess as a fact.

  `keywordClassifier()` is the zero-configuration tier: no network, no model, no
  options. It is what the feature does with the model tier switched off and the
  floor every eval measures against. `runClassifierContract` and
  `memoryClassifier` ship from `@maple-kit/core/testing`.

  **Breaking:** `ConnectorKind` gains `"classifier"`, so an exhaustive `switch`
  or a `Record<ConnectorKind, …>` over it no longer compiles until the new member
  is handled. `CONNECTOR_METHODS` and `REQUIRED_METHODS` gain a row each;
  `REQUIRED_METHODS.classifier` is empty, because a classifier that implements
  neither method is inert rather than invalid.

  `maple connectors` prints the sixth kind, and a kind that requires nothing now
  prints `required: none` rather than a blank the reader has to interpret.

  `docs/assist.md` is the design record — what a score is, and what it never is.

- Updated dependencies [8cdf898]
- Updated dependencies [64eabf6]
  - @maple-kit/core@0.4.0

## 0.3.0

### Patch Changes

- Updated dependencies [f46ab2c]
  - @maple-kit/core@0.3.0

## 0.2.0

### Patch Changes

- Updated dependencies [0b484de]
  - @maple-kit/core@0.2.0

## 0.1.1

### Patch Changes

- Updated dependencies [69fb978]
  - @maple-kit/core@0.1.1

## 0.1.0

### Patch Changes

- 417376e: Every package publishes its licence, its notice and a readme. `files` was
  `["dist"]` and the three texts lived only at the repository root, so the
  artifact met none of Apache-2.0's redistribution terms and every npm page would
  have been blank.

  `@maple-kit/core` no longer carries a private copy of vitest. `/testing` imports
  `describe`, `it` and `expect` for the shared connector contract suite, and with
  vitest undeclared the build wrote it — and chai, expect-type, magic-string and
  tinybench — into `dist/node_modules/`, about half the tarball. Worse than the
  size: the suite registered its tests against that copy rather than the runner
  the consumer invoked, so it collected nothing. vitest is an optional peer
  dependency now, and running the contract suite means running it in your vitest.

- 567b444: Ship the docs in the type declarations and not in the JavaScript.

  Prose was about 46% of `@maple-kit/ui`'s gzipped weight, which is weight every
  application downloads to read something no runtime looks at. Every package's
  build now drops JSDoc from the emitted JavaScript and keeps it in the `.d.ts`,
  which is what an editor reads anyway.

  Two kinds of comment are kept deliberately. `@__PURE__` and
  `@__NO_SIDE_EFFECTS__` stay, because dropping them would silently cost
  tree-shaking. Legal notices stay, and the two ported files in
  `packages/core/src/lib/` are now marked `@preserve` so their BSD-2-Clause and
  MIT attributions reach the published build, which those licences require.

- Updated dependencies [bbb7433]
- Updated dependencies [8038da7]
- Updated dependencies [061766e]
- Updated dependencies [1cb6bcc]
- Updated dependencies [f99659d]
- Updated dependencies [8dd0e2e]
- Updated dependencies [038f2c7]
- Updated dependencies [cf9bd03]
- Updated dependencies [991363a]
- Updated dependencies [417376e]
- Updated dependencies [74adfe4]
- Updated dependencies [8c26051]
- Updated dependencies [473898c]
- Updated dependencies [3b2edc2]
- Updated dependencies [40f2ee4]
- Updated dependencies [22f0fc5]
- Updated dependencies [7181bfd]
- Updated dependencies [7212b52]
- Updated dependencies [02dadef]
- Updated dependencies [657204d]
- Updated dependencies [aed6bc7]
- Updated dependencies [16957ec]
- Updated dependencies [74adfe4]
- Updated dependencies [2d5eb8d]
- Updated dependencies [fbe201b]
- Updated dependencies [f09d860]
- Updated dependencies [25c47f5]
- Updated dependencies [d2f84b7]
- Updated dependencies [5eec274]
- Updated dependencies [a96ffa4]
- Updated dependencies [69ba1e5]
- Updated dependencies [567b444]
- Updated dependencies [16f5582]
- Updated dependencies [9fcecc0]
- Updated dependencies [33c1689]
- Updated dependencies [55dddc9]
- Updated dependencies [bf6e1ea]
  - @maple-kit/core@0.1.0
