import { lazy, Suspense } from "react";

const Thread = lazy(() => import("./ui/ApplicationThread").then((module) => ({ default: module.ApplicationThread })));
export function ApplicationThread(props: { id: string; store?: string }) {
  return (
    <Suspense>
      <Thread {...props} />
    </Suspense>
  );
}
