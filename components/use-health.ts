"use client";

import { useEffect, useState } from "react";
import type { Health } from "@/lib/shared/types";
import { API_CONFIGURED, apiUrl } from "@/lib/client/api";

export function useHealth(): { health: Health | null; failed: boolean } {
  const [health, setHealth] = useState<Health | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!API_CONFIGURED) {
      setFailed(true);
      return () => {
        cancelled = true;
      };
    }

    fetch(apiUrl("/api/health"))
      .then((response) => {
        if (!response.ok) throw new Error("health");
        return response.json() as Promise<Health>;
      })
      .then((data) => {
        if (!cancelled) setHealth(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { health, failed };
}
