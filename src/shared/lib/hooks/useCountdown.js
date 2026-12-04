import { useCallback, useEffect, useState } from "react";

/** Cuenta regresiva en segundos (bloqueo por Retry-After, reenvío de código). */
export function useCountdown(initialSeconds = 0) {
  const [remaining, setRemaining] = useState(Math.max(0, Math.ceil(initialSeconds || 0)));

  useEffect(() => {
    if (remaining <= 0) return undefined;
    const timer = window.setTimeout(() => setRemaining((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  const start = useCallback((seconds) => setRemaining(Math.max(0, Math.ceil(seconds || 0))), []);
  return [remaining, start];
}
