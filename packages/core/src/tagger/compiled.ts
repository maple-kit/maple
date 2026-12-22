/**
 * The same marking for compiled code, where a package ships `jsx(...)` and
 * `createElement(...)` calls rather than JSX. A call is a root by the rule in
 * `component-root.ts`, and the group goes in last in the props object.
 *
 * Only calls through an import of `react/jsx-runtime`, `react/jsx-dev-runtime`
 * or `react` are recognised; a namespace import of the runtime and CommonJS
 * are left alone. docs/tagger.md lists the limits.
 */

import { PATH_ATTRIBUTE } from "./attributes.js";

import type { types as BabelTypes, NodePath } from "@babel/core";

type Types = typeof BabelTypes;

/** The local names a module binds the element factories to. */
export interface RuntimeNames {
  readonly factories: ReadonlySet<string>;
  readonly namespaces: ReadonlySet<string>;
  readonly fragments: ReadonlySet<string>;
}

const RUNTIMES = new Set(["react/jsx-runtime", "react/jsx-dev-runtime"]);
const JSX_FACTORIES = new Set(["jsx", "jsxs", "jsxDEV"]);
const INTRINSIC = /^[a-z]/;
const PROVIDER = /Provider$/;

/** Reads a program's imports, or returns undefined when it imports no factory. */
export function collectRuntimeNames(
  program: NodePath<BabelTypes.Program>,
): RuntimeNames | undefined {
  const names = {
    factories: new Set<string>(),
    namespaces: new Set<string>(),
    fragments: new Set<string>(),
  };

  for (const statement of program.node.body) {
    if (statement.type !== "ImportDeclaration" || statement.importKind === "type") continue;
    const source = statement.source.value;
    if (source !== "react" && !RUNTIMES.has(source)) continue;
    for (const specifier of statement.specifiers) record(names, specifier, source);
  }
  return names.factories.size + names.namespaces.size > 0 ? names : undefined;
}

function record(
  names: { factories: Set<string>; namespaces: Set<string>; fragments: Set<string> },
  specifier: BabelTypes.ImportDeclaration["specifiers"][number],
  source: string,
): void {
  const local = specifier.local.name;
  if (specifier.type !== "ImportSpecifier") {
    if (source === "react") names.namespaces.add(local);
    return;
  }
  const imported =
    specifier.imported.type === "Identifier" ? specifier.imported.name : specifier.imported.value;
  if (imported === "Fragment") names.fragments.add(local);
  const factory = RUNTIMES.has(source) ? JSX_FACTORIES.has(imported) : imported === "createElement";
  if (factory) names.factories.add(local);
}

/** Marks the call with the group when it is a component root. */
export function tagCompiledCall(
  path: NodePath<BabelTypes.CallExpression>,
  names: RuntimeNames,
  group: string,
  types: Types,
): void {
  const { arguments: args } = path.node;
  const [type, props] = args;
  if (!isElementCall(path, names) || !type || type.type === "SpreadElement") return;
  if (isUnmarkable(type, names) || !isRoot(path, names)) return;
  if (props?.type === "SpreadElement") return;

  const entry = types.objectProperty(
    types.stringLiteral(PATH_ATTRIBUTE),
    types.stringLiteral(group),
  );
  args[1] = withEntry(props, entry, types);
}

function isRoot(path: NodePath<BabelTypes.CallExpression>, names: RuntimeNames): boolean {
  let current: NodePath | null = path.parentPath;
  while (current && !current.isFunction()) {
    if (current.isCallExpression() && isElementCall(current, names)) {
      const type = current.node.arguments[0];
      if (type && isIntrinsic(type)) return false;
    }
    current = current.parentPath;
  }
  return true;
}

function isIntrinsic(type: BabelTypes.Node): boolean {
  return type.type === "StringLiteral" && INTRINSIC.test(type.value);
}

/** A fragment or a context provider: a type that takes no props worth marking. */
function isUnmarkable(type: BabelTypes.Node, names: RuntimeNames): boolean {
  if (type.type === "Identifier") return names.fragments.has(type.name) || PROVIDER.test(type.name);
  if (type.type !== "MemberExpression" || type.computed || type.property.type !== "Identifier") {
    return false;
  }
  return type.property.name === "Fragment" || PROVIDER.test(type.property.name);
}

function isElementCall(path: NodePath<BabelTypes.CallExpression>, names: RuntimeNames): boolean {
  const { callee } = path.node;
  if (callee.type === "Identifier") {
    return (
      names.factories.has(callee.name) && path.scope.getBinding(callee.name)?.kind === "module"
    );
  }
  return (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.object.type === "Identifier" &&
    names.namespaces.has(callee.object.name) &&
    callee.property.type === "Identifier" &&
    callee.property.name === "createElement"
  );
}

function withEntry(
  props: BabelTypes.CallExpression["arguments"][number] | undefined,
  entry: BabelTypes.ObjectProperty,
  types: Types,
): BabelTypes.Expression {
  if (props === undefined || isAbsent(props)) return types.objectExpression([entry]);
  if (props.type === "ObjectExpression") {
    if (!hasEntry(props)) props.properties.push(entry);
    return props;
  }
  return types.isExpression(props)
    ? types.objectExpression([types.spreadElement(props), entry])
    : types.objectExpression([entry]);
}

/** `null`, `undefined` and `void 0`: the ways compiled code says "no props". */
function isAbsent(node: BabelTypes.Node): boolean {
  if (node.type === "NullLiteral") return true;
  if (node.type === "Identifier") return node.name === "undefined";
  return node.type === "UnaryExpression" && node.operator === "void";
}

function hasEntry(object: BabelTypes.ObjectExpression): boolean {
  return object.properties.some(
    (property) =>
      property.type === "ObjectProperty" &&
      ((property.key.type === "StringLiteral" && property.key.value === PATH_ATTRIBUTE) ||
        (property.key.type === "Identifier" && property.key.name === PATH_ATTRIBUTE)),
  );
}
