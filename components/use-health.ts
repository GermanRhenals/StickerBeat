"use client";

import { useEffect, useState } from "react";
import type { Health } from "@/lib/shared/types";
import { API_CONFIGURED, apiUrl } from "@/lib/client/api";

export function useHealth(): { health: Health | null; failed: boolean } {
  const [health, setHealth] = useState<Health | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;

    if (!API_CONFIGURED) {
      setFailed(true);
      return () => {
        cancelled = true;
      };
    }

    async function checkHealth() {
      try {
        const response = await fetch(apiUrl("/api/health"), {
          cache: "no-store",
          signal: AbortSignal.timeout(75_000),
        });
        if (!response.ok) throw new Error("health");
        const data = (await response.json()) as Health;
        if (!cancelled) {
          setHealth(data);
          setFailed(false);
        }
      } catch {
        if (cancelled) return;
        setFailed(true);
        const delay = Math.min(30_000, 3_000 * 2 ** attempt);
        attempt += 1;
        retryTimer = setTimeout(checkHealth, delay);
      }
    }

    void checkHealth();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  return { health, failed };
}
