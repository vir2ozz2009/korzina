import { useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { errorKind, HttpError } from "../../../shared/http-error";
import { buyerOrderSearch } from "../../../shared/shop-api";
import { EmptyState } from "../../../ui/EmptyState";
import { ContactSheet, PhoneExit, startContactLogin } from "../../contact";
import { useBuyerOrder } from "../../orders";
import { BuyerEditor } from "./BuyerEditorContent";

export function BuyerEditorScreen() {
  const { number } = useParams({ from: "/orders/$number/edit" });
  const query = useBuyerOrder(Number(number));
  const [login, setLogin] = useState(false);
  const navigate = useNavigate();
  const header = <Header title="Изменить заказ" headingLevel={1} background="card" actions={false} />;
  if (query.isError && errorKind(query.error) === "access")
    return (
      <Screen template="order" header={header}>
        <EmptyState
          title="Войдите в магазин"
          action="Войти"
          onAction={() => {
            startContactLogin();
            setLogin(true);
          }}
        />
        <PhoneExit />
        <ContactSheet
          mode={login ? "telegram" : undefined}
          close={() => {
            setLogin(false);
            void query.refetch();
          }}
        />
      </Screen>
    );
  if (
    !Number.isSafeInteger(Number(number)) ||
    Number(number) <= 0 ||
    (query.error instanceof HttpError && query.error.code === "NOT_FOUND")
  )
    return (
      <Screen template="order" header={header}>
        <EmptyState
          title="Заказ недоступен"
          action="К покупкам"
          onAction={() => void navigate({ to: "/", search: buyerOrderSearch })}
        />
      </Screen>
    );
  return query.data ? (
    <BuyerEditor key={query.data.number} order={query.data} refresh={async () => (await query.refetch()).data} />
  ) : (
    <Screen template="order" header={header} state={{ query }}>
      {null}
    </Screen>
  );
}
