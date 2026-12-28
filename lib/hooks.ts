"use client";

import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";

import { apiRequest } from "@/lib/api";
import type { CostData } from "@/lib/costs";
import { supabase } from "@/lib/supabase";

// Current Supabase session.
export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (isMounted) {
        setSession(data.session);
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  return { session, loading, userId: session?.user.id ?? null };
}

// Everything a vehicle cost. Kept per vehicle, so switching never shows another vehicle's costs.
// data is undefined until the first answer. version: reload when it changes (e.g. the entry count).
export function useCosts(vehicleId: string | null, version?: number) {
  const [results, setResults] = useState<Record<string, { data?: CostData; error: string }>>({});

  const reload = useCallback(async () => {
    if (!vehicleId) return;
    const result = await apiRequest<CostData>(`/api/vehicles/${vehicleId}/expenses`);
    setResults((current) => ({
      ...current,
      [vehicleId]: result.ok ? { data: result.data, error: "" } : { data: current[vehicleId]?.data, error: result.error },
    }));
  }, [vehicleId]);

  useEffect(() => {
    const timerId = window.setTimeout(() => void reload(), 0);
    return () => window.clearTimeout(timerId);
  }, [reload, version]);

  const current = vehicleId ? results[vehicleId] : undefined;
  return { data: current?.data, error: current?.error ?? "", reload };
}
