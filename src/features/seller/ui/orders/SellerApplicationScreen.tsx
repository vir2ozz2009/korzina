import { useParams } from "@tanstack/react-router";
import { ApplicationThread } from "../../../made-to-order";
import { SellerOrdersShell } from "./SellerOrdersShell";
export function SellerApplicationScreen() {
  const { id } = useParams({ strict: false }) as { id: string };
  return (
    <SellerOrdersShell title="Заявка" tabs={false} standalone>
      {(store) => <ApplicationThread key={`${store}:${id}`} id={id} store={store} />}
    </SellerOrdersShell>
  );
}
