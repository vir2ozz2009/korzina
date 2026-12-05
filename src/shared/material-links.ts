export function materialLinksMessage(target: "product" | "collection", count: number) {
  const singular = count % 10 === 1 && count % 100 !== 11;
  const word =
    count % 100 >= 11 && count % 100 <= 14
      ? "баннеров"
      : singular
        ? "баннер"
        : count % 10 >= 2 && count % 10 <= 4
          ? "баннера"
          : "баннеров";
  return `К ${target === "product" ? "товару" : "подборке"} ${singular ? "ведёт" : "ведут"} ${count} ${word} — ${count === 1 ? "он перестанет" : "они перестанут"} показываться`;
}
