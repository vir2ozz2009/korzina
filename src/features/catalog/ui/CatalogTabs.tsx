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
          className={to === active ? "bg-primary-soft text-primary-text" : "bg-card"}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
