import { expect, test } from "bun:test";

import { groupConversations } from "../src/main/Sidebar";
import { titleFrom } from "../src/store/conversations";

test("groups conversations by last activity", () => {
  const now = new Date(2026, 11, 2, 15, 0);
  const at = (d: number, h = 10): number => new Date(2026, 11, d, h).getTime();
  const groups = groupConversations(
    [
      { id: "a", title: "A", model: "m", updatedAt: at(2) },
      { id: "b", title: "B", model: "m", updatedAt: at(1) },
      { id: "c", title: "C", model: "m", updatedAt: new Date(2026, 10, 20).getTime() },
      { id: "d", title: "D", model: "m", updatedAt: new Date(2026, 5, 1).getTime() },
    ],
    now,
  );
  expect(groups.map(([label, items]) => [label, items.map((c) => c.id)])).toEqual([
    ["Today", ["a"]],
    ["Yesterday", ["b"]],
    ["Previous 30 days", ["c"]],
    ["Older", ["d"]],
  ]);
});

test("titles come from the first message", () => {
  expect(titleFrom("  Hello\nworld  ", 0)).toBe("Hello world");
  expect(titleFrom("x".repeat(80), 0)).toHaveLength(60);
  expect(titleFrom("", 1)).toBe("Image");
});
