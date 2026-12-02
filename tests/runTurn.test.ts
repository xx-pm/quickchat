import { expect, test } from "bun:test";

import { buildParams } from "../src/chat/runTurn";
import { DEFAULT_SETTINGS } from "../src/lib/settings";

const history = [{ role: "user" as const, content: "hi" }];

test("sends Claude-only fields to Claude models", () => {
  const p = buildParams({ ...DEFAULT_SETTINGS, model: "claude-opus-5-5", effort: "low" }, history, []);
  expect(p.thinking).toEqual({ type: "adaptive", display: "summarized" });
  expect(p.output_config).toEqual({ effort: "low" });
  expect(p.cache_control).toEqual({ type: "ephemeral" });
  expect(p.tools).toBeUndefined();
});

test("leaves Claude-only fields out for other models and when switched off", () => {
  const other = buildParams({ ...DEFAULT_SETTINGS, model: "gpt-5" }, history, []);
  expect(other.thinking).toBeUndefined();
  expect(other.output_config).toBeUndefined();
  const off = buildParams(
    { ...DEFAULT_SETTINGS, model: "claude-opus-5-5", sendEffort: false, sendPromptCaching: false },
    history,
    [],
  );
  expect(off.output_config).toBeUndefined();
  expect(off.cache_control).toBeUndefined();
});
