import { SearchField } from "../../../../ui/SearchField";

export function CustomerSearch({ value, change }: { value: string; change: (value: string) => void }) {
  return <SearchField value={value} onChange={change} label="Имя или телефон" />;
}

export function searchIsShort(query: string) {
  const trimmed = query.trim();
  const digits = /^[+\d\s()-]+$/u.test(trimmed) ? trimmed.replace(/\D/gu, "") : "";
  return !!trimmed && (digits ? digits.length < 4 : trimmed.length < 2);
}
