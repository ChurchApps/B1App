import { useEffect, useState } from "react";

export function useCountdown(target: Date, interval = 1000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(timer);
  }, [interval]);
  return target.getTime() - now;
}
