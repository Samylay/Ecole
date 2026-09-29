"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "./auth-context";
import type { StudentProgram } from "./programs";

export function usePrograms() {
  const { user } = useAuth();
  const [programs, setPrograms] = useState<StudentProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const version = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++version.current;
    setError(false);
    try {
      const response = await fetch("/api/programs", { cache: "no-store" });
      if (!response.ok) throw new Error("programs_request_failed");
      const data = await response.json();
      if (version.current === request) setPrograms(data.programs);
    } catch {
      if (version.current === request) setError(true);
    } finally {
      if (version.current === request) setLoading(false);
    }
  }, []);
  useEffect(() => {
    setPrograms([]);
    setLoading(true);
    void refresh();
    return () => { version.current++; };
  }, [user?.email, refresh]);
  return { programs, loading, error, refresh };
}
