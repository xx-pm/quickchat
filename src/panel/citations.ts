import type { Link, Nodes, Parent, PhrasingContent, Root } from "mdast";

import type { Source } from "../tools/webSearch";

/** Class on citation links, so the link renderer and CSS can tell them from ordinary links. */
export const CITATION_CLASS = "qc-cite";

const CITATION = /\[(\d{1,3})\]/g;

/**
 * Remark plugin: turns `[n]` in plain text into a link to source n of the answer.
 * Code, inline code, and existing links are left alone; numbers without a source stay as text.
 */
export function remarkCitations(sources: readonly Source[]) {
  return (tree: Root): void => {
    if (sources.length > 0) linkCitations(tree, sources);
  };
}

function linkCitations(node: Parent, sources: readonly Source[]): void {
  const children = node.children as Nodes[];
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (!child) continue;
    if (child.type === "text") {
      const parts = splitCitations(child.value, sources);
      if (parts) {
        children.splice(i, 1, ...parts);
        i += parts.length - 1;
      }
    } else if ("children" in child && child.type !== "link" && child.type !== "linkReference") {
      linkCitations(child, sources);
    }
  }
}

/** Returns the replacement nodes, or null when the text has no citation with a known source. */
export function splitCitations(text: string, sources: readonly Source[]): PhrasingContent[] | null {
  const parts: PhrasingContent[] = [];
  let last = 0;
  for (const match of text.matchAll(CITATION)) {
    const n = Number(match[1]);
    const source = sources[n - 1];
    if (!source) continue;
    if (match.index > last) parts.push({ type: "text", value: text.slice(last, match.index) });
    parts.push(citationLink(n, source));
    last = match.index + match[0].length;
  }
  if (parts.length === 0) return null;
  if (last < text.length) parts.push({ type: "text", value: text.slice(last) });
  return parts;
}

function citationLink(n: number, source: Source): Link {
  return {
    type: "link",
    url: source.url,
    title: source.title,
    children: [{ type: "text", value: String(n) }],
    data: { hProperties: { className: [CITATION_CLASS] } },
  };
}
