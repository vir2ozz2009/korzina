import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight } from "lucide-react";
import { type RefObject, useState } from "react";
import { Button } from "../../../ui/Button";
import { Input } from "../../../ui/Input";
import { ProductImage } from "../../../ui/ProductImage";
import { SheetContent } from "../../../ui/SheetContent";
import { type BroadcastProduct, broadcastRequest } from "../api";
export function ProductPicker({
  store,
  identity,
  open,
  close,
  selected,
  choose,
  returnFocus,
}: {
  store: string;
  identity: string;
  open: boolean;
  close: () => void;
  selected: string | null;
  choose: (product: BroadcastProduct) => void;
  returnFocus: RefObject<HTMLButtonElement | null>;
}) {
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["broadcast-products", identity, search],
    enabled: open,
    retry: false,
    queryFn: ({ signal }) =>
      broadcastRequest<{ products: BroadcastProduct[] }>(
        store,
        `/products?query=${encodeURIComponent(search)}`,
        undefined,
        undefined,
        signal,
      ),
  });
  return (
    <SheetContent
      open={open}
      onOpenChange={(value) => {
        if (!value) close();
      }}
      title="Выбрать товар"
      returnFocus={returnFocus}
      form
    >
      <div className="b144-picker grid gap-3 pb-3">
        <Input
          label="Поиск товара"
          type="search"
          placeholder="Название товара"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {query.data?.products.map((p) => (
          <button
            type="button"
            key={p.id}
            className="b144-product-row flex min-h-16 w-full items-center gap-3 rounded-md bg-input p-2 text-left [&>img]:size-12 [&>img]:shrink-0 [&>img]:rounded-sm [&>img]:bg-card [&>img]:object-contain [&>span]:grid [&>span]:min-w-0 [&>span]:flex-1 [&>span]:gap-1 [&_strong]:text-body [&_small]:text-body [&_small]:text-muted-foreground [&>svg]:shrink-0"
            onClick={() => choose(p)}
          >
            <ProductImage image={p.image} alt="" className="size-12 shrink-0" />
            <span>
              <strong>{p.name}</strong>
              <small>{p.detail}</small>
            </span>
            {p.id === selected ? <Check size={20} /> : <ChevronRight size={20} />}
          </button>
        ))}
        {query.isPending && <p role="status">Загружаем товары…</p>}
        {query.isError && (
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Не удалось загрузить. Повторить
          </Button>
        )}
        {query.data?.products.length === 0 && <p>Товары не найдены</p>}
      </div>
    </SheetContent>
  );
}
