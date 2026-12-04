import { useBlocker } from "@tanstack/react-router";
import { useEffect } from "react";

export function useBuyerEditorNavigation({
  dirty,
  pending,
  unknown,
  picker,
  closePicker,
}: {
  dirty: boolean;
  pending: boolean;
  unknown: boolean;
  picker: boolean;
  closePicker: () => void;
}) {
  const blocker = useBlocker({
    shouldBlockFn: () => picker || dirty || pending || unknown,
    enableBeforeUnload: dirty || pending || unknown,
    withResolver: true,
  });
  useEffect(() => {
    if (blocker.status === "blocked" && picker) {
      closePicker();
      blocker.reset();
    }
  }, [blocker, picker, closePicker]);
  return blocker;
}
