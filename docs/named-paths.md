# Named paths

Name groups of source files, and see on the preview which parts of a screen
come from which group. The case it was made for: telling at a glance whether a
screen reuses the design system or local code.

## Configure

The build names the groups; the options are in [the tagger doc](./tagger.md).
Each group lists repository globs, relative to the project root, or names whole
packages from `node_modules` under `packages`.

```ts
maple({
  tagger: true,
  namedPaths: {
    designSystem: { packages: ["@acme/ui"] }, // a package
    localUi: ["src/components/ui/**"], // repository files
  },
});
```

The first group a file belongs to wins. Every component rendered from a
matched file carries `data-maple-path="<group>"` on its root elements, and the
attribute is stripped from a production build with the other `data-maple-`
attributes. Named paths work only where tagging does.

## See it

Press `d` anywhere on the page, or switch on **Outline named paths** in the
island's settings. Each group is outlined in its own colour, and a chip in the
corner lists the groups with a count of elements each. The colour of a group is
a function of the names present, so it is the same on every load.

`d` works whenever Maple is enabled, island open or not. It does nothing while
focus is in a text field, with a modifier held, or on a held key.

The choice is remembered per origin. `?maple-paths=on` or `?maple-paths=off`
in a link wins over it, and the `outlinePaths` prop on `<Maple>` sets the
default for a viewer who has chosen nothing. See
[configuration](./configuration.md#outline-named-paths).

## Limits

- The outline is `outline` with `!important`, drawn inside the element. It can
  hide an outline the page draws itself, such as a focus ring, while it is on.
- Only the root elements of a component are marked, so the elements it writes
  itself are inside its outline and not outlined again.
- A component whose DOM root belongs to another group (a wrapper around a
  third-party primitive) is outlined in the innermost group that marks it.
- More than eight groups reuse colours.
- The stylesheet is constructed and adopted, never injected as a `<style>`, so
  the outline needs no `style-src 'unsafe-inline'`; see
  [overlay-csp.md](./overlay-csp.md).
