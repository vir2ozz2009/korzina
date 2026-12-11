import { Link } from "@tanstack/react-router";

const tabs = [
  ["/categories", "Категории"],
  ["/collections", "Подборки"],
  ["/brands", "Бренды"],
] as const;
export function CatalogTabs({ active }: { active: (typeof tabs)[number][0] }) {
  return (
    <nav className="r2-tabs" aria-label="Разделы каталога">
      {tabs.map(([to, label]) => (
        <Link
          key={to}
          to={to}
          search={(p) => ({ shop: p.shop })}
          replace
          resetScroll={false}
          aria-current={to === active ? "page" : undefined}
          className={`min-h-11 shrink-0 rounded-pill px-4 text-label ${to === active ? "bg-foreground text-card" : "bg-card"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
