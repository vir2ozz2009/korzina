import { ArrowLeft } from "lucide-react";
import { type ComponentProps, type RefObject, useEffect, useRef } from "react";
import { useBack } from "../../../app/shell/useBack";
import { IconButton } from "../../../ui/IconButton";
import { SearchInput } from "./SearchInput";
export function SearchHeader(props: ComponentProps<typeof SearchInput>) {
  const back = useBack();
  return (
    <section className="r2-searchbar" aria-label="Поиск">
      <IconButton aria-label="Назад" onClick={back}>
        <ArrowLeft size={22} />
      </IconButton>
      <SearchInput {...props} />
    </section>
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
