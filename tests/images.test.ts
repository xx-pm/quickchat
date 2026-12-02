import { expect, test } from "bun:test";

import { MAX_EDGE, targetSize } from "../src/images/prepare";

test("keeps small images unchanged", () => {
  expect(targetSize(800, 600)).toEqual({ width: 800, height: 600 });
});

test("scales the long edge down to the limit and keeps the aspect ratio", () => {
  expect(targetSize(5120, 2880)).toEqual({ width: MAX_EDGE, height: 882 });
  expect(targetSize(1000, 4000)).toEqual({ width: 392, height: MAX_EDGE });
});
