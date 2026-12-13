import { useEffect, useState } from "react";

// Native dialogs can mark their automatic focus as visible after a pointer tap.
export function usePointerFocus(initial = false) {
  const [pointer, setPointer] = useState(initial);
  useEffect(() => {
    if (!pointer) return;
    const keyboard = () => setPointer(false);
    window.addEventListener("keydown", keyboard, true);
    return () => window.removeEventListener("keydown", keyboard, true);
  }, [pointer]);
  return {
    "data-pointer-focus": pointer || undefined,
    onPointerDownCapture: () => setPointer(true),
  };
}
