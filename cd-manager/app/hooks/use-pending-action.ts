"use client";

import { useCallback, useRef, useState } from "react";

/**
 * Runs one asynchronous action at a time and exposes the key of the action
 * that is currently in flight. IR sequences must not overlap, and the key lets
 * the button that started the action show progress until it finishes.
 */
const usePendingAction = () => {
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const busyRef = useRef(false);

  const run = useCallback(
    async (key: string, action: () => Promise<void>): Promise<boolean> => {
      if (busyRef.current) return false;

      busyRef.current = true;
      setPendingKey(key);

      try {
        await action();
        return true;
      } finally {
        busyRef.current = false;
        setPendingKey(null);
      }
    },
    [],
  );

  return { pendingKey, run };
};

export default usePendingAction;
