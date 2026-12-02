export type Effort = "low" | "medium" | "high";
export type Transport = "webview" | "tauri";

export interface Settings {
  /** LiteLLM base URL without `/v1`, e.g. `https://llm.example.com`. */
  gatewayUrl: string;
  model: string;
  effort: Effort;
  webSearch: boolean;
  hideOnBlur: boolean;
  /** `webview`: browser fetch (needs CORS). `tauri`: Rust HTTP client (no CORS). */
  transport: Transport;
  /** Claude-only request fields. Each can be switched off if the gateway rejects it (M0 check). */
  sendEffort: boolean;
  sendThinkingSummary: boolean;
  sendPromptCaching: boolean;
  systemPrompt: string;
}

export const DEFAULT_SETTINGS: Settings = {
  gatewayUrl: "",
  model: "",
  effort: "low",
  webSearch: true,
  hideOnBlur: true,
  transport: "tauri",
  sendEffort: true,
  sendThinkingSummary: true,
  sendPromptCaching: true,
  systemPrompt: "",
};

const STORAGE_KEY = "quickchat.settings.v1";

// Spike only: settings live in localStorage. M1 moves them to a JSON file (spec 8.8).
export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Settings stay in memory for this session.
  }
}

export function normaliseGatewayUrl(url: string): string {
  return url.trim().replace(/\/+$/, "").replace(/\/v1$/, "");
}
