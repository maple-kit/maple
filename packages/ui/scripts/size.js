/**
 * The bundle budget, asserted at build time.
 *
 * It runs as the second half of this package's `build`, so the CI build job
 * enforces it. It measures this package's own emitted modules only.
 *
 * The stylesheet is weighed first, on its own: the overlay adopts one sheet,
 * so charging its rules to whichever column reached them first moved the
 * component columns whenever a rule was added elsewhere.
 */

import { readFileSync } from "node:fs";
import { dirname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const DIST = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist");

/**
 * The mock box alone, which is also what a page with no `<Maple />` carries.
 * 4.25 KB search buttons; 4.5 stand-in field; 4.6 title row; 4.7 short links.
 */
const MOCK_MAX = 4.7 * 1024;

/** Each budget is the gzipped size of the modules only that column reaches. */
const BUDGETS = [
  // 13 KB until the score card; 14 KB until the mock box, whose rules ride in
  // this sheet so Maple.Mock needs no second one inside <Maple /> (a page that
  // only mocks adopts MOCK_CSS, weighed below); 16 KB once its menu joined;
  // 17 KB for the popup and sign-in; 17.5 resize handles; 18.5 leaf menu, drafts.
  { name: "the adopted stylesheet", entries: ["stylesheet.js"], max: 18.5 * 1024 },
  // 22 KB until the wordmark; 24 sign-off, unsent list; 26 the pixel leaf
  // (docs/branding.md); 28, 29 drafts; 30 import, export; 31 solo; 32 shared
  // popup; 35 resizable card, edge indicators; 36 pins that follow the DOM;
  // 37 KB for the route's context read; 39.5 for the leaf menu and drafts segment.
  {
    name: "root + marks + island + icons",
    entries: ["index.js", "marks/index.js", "island/index.js", "icons/index.js"],
    max: 39.5 * 1024,
  },
  // 9 KB until the score card. The extra 1 KB is the card, the kind control
  // and the context card's disclosure. Every byte of it is inert on a
  // deployment with no classifier configured, which is the default. 10.5 KB
  // for the signed-out buttons; 11 KB for Copy, Delete and the solo Save.
  { name: "composer, on top", entries: ["composer/index.js"], max: 11 * 1024 },
  { name: "picker, on top", entries: ["picker/index.js"], max: 3 * 1024 },
  { name: "notice, on top", entries: ["notice/index.js"], max: 1024 },
  { name: "the mock box, on top", entries: ["mock/index.js"], max: MOCK_MAX },
  // Loaded by the box only on a page with evaluated flags or identity rules;
  // 2.5 KB once it read real values and folded long lists; 2.75 KB for the
  // "server" tag on a flag the server read; 2.8 KB for the Flags title row.
  {
    name: "the box's flags and identity, loaded later",
    entries: ["mock/layers.js"],
    max: 2.8 * 1024,
  },
  // Loaded only when a reviewer opens "Search all APIs" or "Search all flags".
  { name: "the box's search, loaded on demand", entries: ["mock/search.js"], max: 2 * 1024 },
  // 1 KB until the sign-in steps and the linked branch chip joined it.
  // Loaded only the first time the outline of named paths is turned on: the
  // chip, its rules and the engine's glue. `<Maple />` keeps a stub.
  {
    name: "the named-path chip, loaded on demand",
    entries: ["paths/legend.js"],
    max: 1.5 * 1024,
  },
  { name: "the default composition, on top", entries: ["maple.js"], max: 1.5 * 1024 },
];

// Static imports only: a dynamic `import("./x.js")` is a chunk loaded later,
// weighed as an entry of its own rather than charged to whoever loads it.
const RELATIVE_IMPORT = /(?:from|import)\s+["'](\.[^"']+)["']/g;
const LAZY_IMPORT = /import\(\s*["'](\.[^"']+)["']\s*\)/g;
const PACKAGE_IMPORT = /(?:from|import)[\s(]+["']([^."'][^"']*)["']/g;

/**
 * What an entry must never reach: the box carries no other part, and the
 * composition, which carries the box, never imports the interceptor.
 */
const FORBIDDEN = [
  {
    entry: "mock/index.js",
    modules: /^(island|composer|marks|picker)\//,
    packages: /^$/,
    // 8.5 KB until a long flag value wrapped and clamped (a few rules);
    // 8.75 KB until the stand-in search field; 9.25 title-row search; 9.5 short links.
    max: 9.5 * 1024,
  },
  {
    entry: "maple.js",
    modules: /^$/,
    packages: /^(@mswjs\/interceptors|@maple-kit\/mock|@maple-kit\/mock\/(install|msw|node))$/,
  },
];

function read(id) {
  return readFileSync(join(DIST, id), "utf8");
}

/** Every module reachable from an entry by a relative import, the entry included. */
function graph(entries) {
  const seen = new Set();
  const queue = [...entries];

  while (queue.length > 0) {
    const id = queue.pop();
    if (id === undefined || seen.has(id)) continue;
    seen.add(id);

    const source = read(id);
    for (const [, specifier] of source.matchAll(RELATIVE_IMPORT)) {
      queue.push(normalize(join(dirname(id), specifier)));
    }
  }
  return seen;
}

/** Gzipped bytes of the modules, concatenated in a stable order. */
function weigh(ids) {
  const sorted = [...ids].sort();
  return gzipSync(sorted.map(read).join("\n"), { level: 9 }).byteLength;
}

/** Every bare specifier the modules import. */
function packagesOf(ids) {
  return new Set([...ids].flatMap((id) => [...read(id).matchAll(PACKAGE_IMPORT)].map((m) => m[1])));
}

let failed = false;

// Every lazy chunk must be one a budget names, or it would be weighed nowhere.
const budgeted = new Set(BUDGETS.flatMap((budget) => budget.entries));
for (const id of graph(BUDGETS.flatMap((budget) => budget.entries))) {
  for (const [, specifier] of read(id).matchAll(LAZY_IMPORT)) {
    const lazy = normalize(join(dirname(id), specifier));
    if (budgeted.has(lazy)) continue;
    failed = true;
    process.stderr.write(`${id} loads ${lazy} later, and no budget weighs it\n`);
  }
}

for (const rule of FORBIDDEN) {
  const modules = graph([rule.entry]);
  const reached = [
    ...[...modules].filter((id) => rule.modules.test(id)),
    ...[...packagesOf(modules)].filter((name) => rule.packages.test(name)),
  ];
  const bytes = weigh(modules);
  const kb = (bytes / 1024).toFixed(1);
  if (reached.length > 0) {
    failed = true;
    process.stderr.write(`${rule.entry} reaches what it must not: ${reached.sort().join(", ")}\n`);
  } else if (rule.max !== undefined && bytes > rule.max) {
    failed = true;
    process.stderr.write(`${rule.entry}: ${kb} KB gzipped alone, over ${rule.max / 1024} KB\n`);
  } else {
    process.stdout.write(`${rule.entry}: ${kb} KB gzipped with everything it reaches, clean\n`);
  }
}

const counted = new Set();

for (const budget of BUDGETS) {
  const own = new Set([...graph(budget.entries)].filter((id) => !counted.has(id)));
  for (const id of own) counted.add(id);

  const bytes = weigh(own);
  const kb = (bytes / 1024).toFixed(1);
  const limit = (budget.max / 1024).toFixed(0);

  if (bytes > budget.max) {
    failed = true;
    process.stderr.write(`${budget.name}: ${kb} KB gzipped, over the ${limit} KB budget\n`);
    process.stderr.write(`  ${own.size} modules: ${[...own].sort().join(", ")}\n`);
  } else {
    process.stdout.write(`${budget.name}: ${kb} KB gzipped, under ${limit} KB\n`);
  }
}

if (failed) {
  process.stderr.write("The budget is in packages/ui/scripts/size.js. Raising it is a decision.\n");
  process.exit(1);
}
