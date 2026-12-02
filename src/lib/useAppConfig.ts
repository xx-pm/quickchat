import { useCallback, useEffect, useState } from "react";

import { emitConfigChanged, onConfigChanged } from "./events";
import { native } from "./native";
import { loadSettings, saveSettings, type Settings } from "./settings";

export interface Keys {
  litellm: string | null;
  tavily: string | null;
}

export interface AppConfig {
  settings: Settings;
  keys: Keys;
  /** Saves settings and any new keys, and tells the other window. */
  save(next: Settings, newKeys: { litellm?: string; tavily?: string }): Promise<void>;
  update(patch: Partial<Settings>): void;
}

/** Settings and keys, kept in sync between the panel and the main window. */
export function useAppConfig(): AppConfig {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [keys, setKeys] = useState<Keys>({ litellm: null, tavily: null });

  const reloadKeys = useCallback(async () => {
    const [litellm, tavily] = await Promise.all([
      native.getSecret("litellm_key").catch(() => null),
      native.getSecret("tavily_key").catch(() => null),
    ]);
    setKeys({ litellm, tavily });
  }, []);

  useEffect(() => {
    void reloadKeys();
    const unlisten = onConfigChanged(() => {
      setSettings(loadSettings());
      void reloadKeys();
    });
    return () => void unlisten.then((fn) => fn());
  }, [reloadKeys]);

  const save = useCallback(async (next: Settings, newKeys: { litellm?: string; tavily?: string }) => {
    if (newKeys.litellm) await native.setSecret("litellm_key", newKeys.litellm);
    if (newKeys.tavily) await native.setSecret("tavily_key", newKeys.tavily);
    setKeys((k) => ({ litellm: newKeys.litellm ?? k.litellm, tavily: newKeys.tavily ?? k.tavily }));
    saveSettings(next);
    setSettings(next);
    await emitConfigChanged();
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      saveSettings(next);
      return next;
    });
    void emitConfigChanged();
  }, []);

  return { settings, keys, save, update };
}
