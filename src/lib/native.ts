import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export type SecretName = "litellm_key" | "tavily_key";

/** Typed wrappers around the Rust commands in `src-tauri/src`. */
export const native = {
  showPanel: (): Promise<void> => invoke("show_panel"),
  hidePanel: (): Promise<void> => invoke("hide_panel"),
  resizePanel: (height: number): Promise<number> => invoke("resize_panel", { height }),
  openMain: (conversationId: string | null): Promise<void> => invoke("open_main", { conversationId }),
  setHideOnBlur: (enabled: boolean): Promise<void> => invoke("set_hide_on_blur", { enabled }),
  captureRegion: (): Promise<string | null> => invoke("capture_region"),
  readCapture: (path: string): Promise<ArrayBuffer> => invoke("read_capture", { path }),
  getSecret: (name: SecretName): Promise<string | null> => invoke("get_secret", { name }),
  setSecret: (name: SecretName, value: string): Promise<void> =>
    invoke("set_secret", { name, value }),
};

export function onPanelShown(cb: (hotkeyMs: number | null) => void): Promise<UnlistenFn> {
  return listen<{ hotkey_ms: number | null }>("panel:shown", (e) => cb(e.payload.hotkey_ms));
}

export function onPanelHidden(cb: () => void): Promise<UnlistenFn> {
  return listen("panel:hidden", () => cb());
}

export function onScreenshotCaptured(cb: (path: string) => void): Promise<UnlistenFn> {
  return listen<{ path: string }>("screenshot:captured", (e) => cb(e.payload.path));
}
