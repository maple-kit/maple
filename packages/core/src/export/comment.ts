/**
 * One comment, as the markdown a pull-request body carries for it: the table
 * row a person reads and the fenced block an agent reads. A single comment is
 * the same shape as a set, so what a reviewer copies pastes anywhere a pull
 * request's export does.
 */

import { exportMarkdown } from "./markdown.js";

import type { Comment } from "../types.js";
import type { ExportOptions, MarkdownExport } from "./markdown.js";

/** Exports `comment` alone. Approvals belong to a surface, not to a comment. */
export function exportComment(
  comment: Comment,
  options: Omit<ExportOptions, "approvals">,
): MarkdownExport {
  return exportMarkdown([comment], options);
}
