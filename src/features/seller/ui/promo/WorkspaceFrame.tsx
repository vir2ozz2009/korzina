import type { ComponentProps } from "react";
import { Screen } from "../../../../app/shell/Screen";

export function WorkspaceFrame({ detail, ...props }: ComponentProps<typeof Screen> & { detail: boolean }) {
  return detail ? <Screen {...props} /> : props.children;
}
