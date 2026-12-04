import { useCallback, useMemo, useState, type ClipboardEvent, type DragEvent } from "react";

import { imageFiles, prepareImage, type PreparedImage } from "../images/prepare";

export interface Attachments {
  attachments: PreparedImage[];
  error: string | null;
  setError(error: string | null): void;
  add(blob: Blob, preferPng: boolean): Promise<void>;
  remove(index: number): void;
  clear(): void;
  onPaste(e: ClipboardEvent<HTMLElement>): void;
  onDrop(e: DragEvent<HTMLElement>): void;
}

/** Images waiting to be sent, from paste, drop, or screenshot. */
export function useAttachments(): Attachments {
  const [attachments, setAttachments] = useState<PreparedImage[]>([]);
  const [error, setError] = useState<string | null>(null);

  const add = useCallback(async (blob: Blob, preferPng: boolean) => {
    try {
      const image = await prepareImage(blob, preferPng);
      setAttachments((a) => [...a, image]);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const addFiles = useCallback(
    (files: File[]) => files.forEach((f) => void add(f, f.type === "image/png")),
    [add],
  );

  const remove = useCallback((index: number) => setAttachments((a) => a.filter((_, i) => i !== index)), []);
  const clear = useCallback(() => setAttachments([]), []);

  const onPaste = useCallback(
    (e: ClipboardEvent<HTMLElement>) => {
      const files = imageFiles(e.clipboardData.items);
      if (files.length === 0) return;
      e.preventDefault();
      addFiles(files);
    },
    [addFiles],
  );

  const onDrop = useCallback(
    (e: DragEvent<HTMLElement>) => {
      const files = imageFiles(e.dataTransfer.files);
      if (files.length === 0) return;
      e.preventDefault();
      addFiles(files);
    },
    [addFiles],
  );

  // Callers put these functions in effect dependencies, so they must keep their identity across
  // renders. A new `clear` per render made the main window's subscribe effect rerun after every
  // render, which reloaded the chat list in an endless loop.
  return useMemo(
    () => ({ attachments, error, setError, add, remove, clear, onPaste, onDrop }),
    [attachments, error, add, remove, clear, onPaste, onDrop],
  );
}
