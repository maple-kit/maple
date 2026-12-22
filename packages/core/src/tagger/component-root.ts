/**
 * Which JSX elements are the root of a component, and so carry the group name.
 *
 * A root is an element with no intrinsic JSX ancestor in the same function.
 * Composite elements count, so a design-system wrapper around a third-party
 * primitive marks the DOM node the primitive renders. A fragment is no element
 * at all, so each of its top-level children is a root. A callback such as a
 * `.map` argument is its own function: its top element is a root too.
 */

import type { types as BabelTypes, NodePath } from "@babel/core";

const INTRINSIC = /^[a-z]/;

/** True for `<div>` and friends: a host element, not a component. */
export function isIntrinsicName(name: BabelTypes.JSXOpeningElement["name"]): boolean {
  return name.type === "JSXIdentifier" && INTRINSIC.test(name.name);
}

const PROVIDER = /Provider$/;

/** Names that take no props worth marking: a fragment, or a context provider. */
export function isUnmarkableName(name: BabelTypes.JSXOpeningElement["name"]): boolean {
  if (name.type === "JSXIdentifier") return name.name === "Fragment" || PROVIDER.test(name.name);
  return (
    name.type === "JSXMemberExpression" &&
    (name.property.name === "Fragment" || PROVIDER.test(name.property.name))
  );
}

/** True when this opening element is a component root that can take the attribute. */
export function isComponentRoot(path: NodePath<BabelTypes.JSXOpeningElement>): boolean {
  if (isUnmarkableName(path.node.name)) return false;

  let current: NodePath | null = path.parentPath?.parentPath ?? null;
  while (current && !current.isFunction()) {
    if (current.isJSXElement() && isIntrinsicName(current.node.openingElement.name)) return false;
    current = current.parentPath;
  }
  return true;
}
