import { ArrowLeft } from "lucide-react";
import { type ComponentProps, type RefObject, useEffect, useRef } from "react";
import { useBack } from "../../../app/shell/useBack";
import { IconButton } from "../../../ui/IconButton";
import { SearchInput } from "./SearchInput";
export function SearchHeader(props: ComponentProps<typeof SearchInput>) {
  const back = useBack();
  return (
    <div className="r2-searchbar">
      <h1 className="sr-only">Поиск</h1>
      <IconButton aria-label="Назад" onClick={back}>
        <ArrowLeft size={22} />
      </IconButton>
      <SearchInput {...props} />
    </div>
  );
}

const focusedEntries = new Set<string>();
export function useSearchFocus(field: RefObject<HTMLTextAreaElement | null>, query?: string) {
  const initial = useRef(query);
  useEffect(() => {
    const key = window.history.state?.key ?? "initial";
    if (!initial.current && !focusedEntries.has(key)) {
      focusedEntries.add(key);
      field.current?.focus();
    }
  }, [field]);
}
