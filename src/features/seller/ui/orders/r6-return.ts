import { useEffect, useRef } from "react";
import { sellerHistory } from "../../../../app/shell/tab-history";
import { sellerOrderRevisions as revisions } from "../../order-search";

// UI history only. Query caches remain the authority for loaded pages and revisions.

export function useR6Return(scope: string, href: string, revision?: number) {
  const cachedOnEntry = useRef(revision !== undefined);
  useEffect(() => {
    if (revision === undefined) return;
    const key = `${scope}:${href}`;
    const previous = revisions.get(key);
    revisions.set(key, revision);
    if (previous === undefined || (previous === revision && cachedOnEntry.current)) return;
    sellerHistory.savePosition(href, 0);
    const frame = requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "instant" }));
    cachedOnEntry.current = true;
    return () => cancelAnimationFrame(frame);
  }, [scope, href, revision]);
}
