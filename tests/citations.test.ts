import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { remarkCitations, splitCitations } from "../src/panel/citations";

const sources = [
  { title: "Alpha", url: "https://a.example/" },
  { title: "Beta", url: "https://b.example/" },
];

function render(markdown: string): string {
  return renderToStaticMarkup(
    createElement(ReactMarkdown, { remarkPlugins: [remarkGfm, [remarkCitations, sources]] }, markdown),
  );
}

describe("splitCitations", () => {
  test("returns null when no citation has a source", () => {
    expect(splitCitations("no citations", sources)).toBeNull();
    expect(splitCitations("out of range [3]", sources)).toBeNull();
  });

  test("keeps the text around citations", () => {
    const parts = splitCitations("A [1][2] and [9].", sources);
    expect(parts?.map((p) => p.type)).toEqual(["text", "link", "link", "text"]);
    expect(parts?.[3]).toEqual({ type: "text", value: " and [9]." });
  });
});

describe("remarkCitations", () => {
  test("turns [n] into a link to source n", () => {
    const html = render("Fast [1], cheap [2][1].");
    expect(html).toContain('<a href="https://a.example/" title="Alpha" class="qc-cite">1</a>');
    expect(html).toContain('<a href="https://b.example/" title="Beta" class="qc-cite">2</a>');
    expect(html).not.toContain("[1]");
  });

  test("leaves code, unknown numbers, and existing links alone", () => {
    const html = render("`arr[1]` and [7] and [see [1]](https://c.example/)\n\n```\nx[2]\n```");
    expect(html).toContain("<code>arr[1]</code>");
    expect(html).toContain("[7]");
    expect(html).toContain("x[2]");
    expect(html).not.toContain("qc-cite");
  });
});
