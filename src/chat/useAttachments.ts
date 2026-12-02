import { useCallback, useState, type ClipboardEvent, type DragEvent } from "react";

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

  return {
    attachments,
    error,
    setError,
    add,
    remove: (index) => setAttachments((a) => a.filter((_, i) => i !== index)),
    clear: () => setAttachments([]),
    onPaste: (e) => {
      const files = imageFiles(e.clipboardData.items);
      if (files.length === 0) return;
      e.preventDefault();
      addFiles(files);
    },
    onDrop: (e) => {
      const files = imageFiles(e.dataTransfer.files);
      if (files.length === 0) return;
      e.preventDefault();
      addFiles(files);
    },
  };
}
