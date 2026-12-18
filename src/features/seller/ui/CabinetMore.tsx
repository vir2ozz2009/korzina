import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  Clock3,
  CreditCard,
  FileSpreadsheet,
  History,
  Info,
  LogOut,
  MessageCircle,
  Store,
  Truck,
  UserRound,
  Users,
} from "lucide-react";
import { SectionHeader } from "../../../ui/SectionHeader";
import type { useCabinet } from "../api";
import { Row, Section } from "./SellerSections";

type Shop = NonNullable<ReturnType<typeof useCabinet>["data"]>["current"];
export function CabinetMore({ shop, onLogout }: { shop: Shop; onLogout: () => void }) {
  const search = useRouterState({ select: (state) => state.location.searchStr });
  const navigate = useNavigate();
  const go = (path: string) => {
    const params = new URLSearchParams(search);
    if (shop) params.set("store", shop.slug);
    void navigate({ href: path + (params.size ? `?${params}` : "") });
  };
  const settings = !!shop && (!shop.teamRole || shop.permissions.includes("shop_settings"));
  const team = shop?.role === "owner" || shop?.teamRole === "manager";
  const groups = [
    [
      "Магазин",
      [
        {
          title: "Настроить витрину",
          Icon: Store,
          path: "/seller/showcase",
          visible: !shop?.teamRole || shop.permissions.includes("products"),
        },
        {
          title: "Таблицы",
          Icon: FileSpreadsheet,
          path: "/seller/tables",
          visible:
            !!shop &&
            (shop.role === "owner" || shop.permissions.includes("products") || shop.permissions.includes("exports")),
        },
        { title: "О магазине", Icon: Info, path: "/seller/shop-data", visible: settings },
        { title: "Часы работы", Icon: Clock3, path: "/seller/hours", visible: settings },
        { title: "Доставка и самовывоз", Icon: Truck, path: "/seller/receiving", visible: settings },
        { title: "Оплата", Icon: CreditCard, path: "/seller/payments", visible: settings },
      ],
    ],
    [
      "Команда и связь",
      [
        { title: "Сотрудники", Icon: Users, path: "/seller/team", visible: shop?.role === "owner" },
        { title: "История действий", Icon: History, path: "/seller/history", visible: team },
        { title: "Бот магазина", Icon: MessageCircle, path: "/seller/bot", visible: team },
        { title: "Уведомления", Icon: Bell, path: "/seller/notifications", visible: team },
      ],
    ],
    [
      "Аккаунт",
      [
        { title: "Профиль продавца", Icon: UserRound, path: "/seller/profile", visible: true },
        { title: "Выйти", Icon: LogOut, path: "", visible: true },
      ],
    ],
  ] as const;
  return (
    <div className="smm-more space-y-4">
      {groups.map(([group, items]) => {
        const rows = items.filter((row) => row.visible);
        return rows.length ? (
          <section key={group}>
            <div className="smm-group-title">
              <SectionHeader title={group} />
            </div>
            <Section>
              {rows.map(({ title, Icon, path }) => (
                <Row
                  key={title}
                  title={title}
                  Icon={Icon}
                  tone={path ? "primary" : "neutral"}
                  arrow={!!path}
                  onClick={() => (path ? go(path) : onLogout())}
                />
              ))}
            </Section>
          </section>
        ) : null;
      })}
    </div>
  );
}
