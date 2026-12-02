import { useEffect, useState } from "react";

export function useCheckingNotice(checking: boolean, hasSnapshot: boolean) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!checking) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), 2000);
    return () => window.clearTimeout(timer);
  }, [checking]);
  return checking && (!hasSnapshot || slow);
}
