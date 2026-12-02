import type { ReactNode } from "react";
import { Screen } from "../../../app/shell/Screen";
import type { FavoriteProductTerms, SellerFavoriteProgram } from "../../../shared/contracts/favorite-product";
import { Card } from "../../../ui/Card";
import { Header } from "../../../ui/Header";
import { useSellerProducts } from "../seller-api";
import { ExampleCart } from "./ExampleCart";
import { Feedback } from "./Feedback";
export type ExampleProps = {
  store: string;
  account: string;
  terms: FavoriteProductTerms;
  program: SellerFavoriteProgram;
  back: () => void;
  publish: () => void;
  busy: boolean;
  notices: ReactNode;
  tabs: ReactNode;
};
export function SellerExample(props: ExampleProps) {
  const catalog = useSellerProducts(props.store, props.account, "");
  const items = catalog.data?.pages[0]?.items;
  return (
    <Screen template="checkout" header={<Header title="Пример корзины" onBack={props.back} />} after={props.tabs}>
      {items ? (
        <ExampleCart
          {...props}
          initial={items.slice(0, 2).flatMap((p) => {
            const v = p.variants.find((v) => v.available);
            return v ? [{ variantId: v.id, quantity: 1 }] : [];
          })}
        />
      ) : catalog.error ? (
        <Feedback error={catalog.error} retry={() => void catalog.refetch()} />
      ) : (
        <Card aria-busy="true">Загружаем пример…</Card>
      )}
    </Screen>
  );
}
