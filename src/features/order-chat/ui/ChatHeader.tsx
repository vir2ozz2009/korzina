import { useNavigate } from "@tanstack/react-router";
import { bootstrap } from "../../../app/bootstrap";
import { Header } from "../../../app/shell/Header";
import { buyerOrderSearch } from "../../../shared/shop-api";
import { ProductImage } from "../../../ui/ProductImage";
import { buyerStageLabel } from "../../orders";
import { useChatHistory } from "../api";
export function ChatHeader({ number, store }: { number: number; store?: string }) {
  const query = useChatHistory(number, store);
  const data = query.isError ? undefined : query.data?.pages[0];
  const navigate = useNavigate();
  return (
    <Header
      title={store ? (data?.name ?? "Покупатель") : (bootstrap?.name ?? "Магазин")}
      subtitle={`Заказ №${number}${data?.stage ? ` · ${buyerStageLabel(data.stage)}` : ""}`}
      leading={
        <span className="photo-box size-10">
          <ProductImage image={data?.image ?? null} alt="" sizes="40px" className="size-full" />
        </span>
      }
      onTitleClick={() =>
        void (store
          ? navigate({ to: "/seller/orders/$number", params: { number: String(number) }, search: { store } })
          : navigate({ to: "/orders/$number", params: { number: String(number) }, search: buyerOrderSearch }))
      }
    />
  );
}
