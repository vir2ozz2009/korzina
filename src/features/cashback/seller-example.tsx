import { type ReactNode, useRef, useState } from "react";
import { Screen } from "../../app/shell/Screen";
import type { CashbackSelection, CashbackTerms } from "../../shared/contracts/cashback";
import { formatMinor, fromBasisPoints, parseMinorInput } from "../../shared/money";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Header } from "../../ui/Header";
import { Input } from "../../ui/Input";
import { ListItem } from "../../ui/ListItem";
import { ProductImage } from "../../ui/ProductImage";
import { Sheet } from "../../ui/Sheet";
import { useSellerExample } from "./seller-api";
import { CashbackAmountSheet } from "./ui/CashbackAmountSheet";
import { CashbackMark } from "./ui/CashbackMark";
import { CashbackSection } from "./ui/CashbackSection";

type Props = {
  store: string;
  terms: CashbackTerms;
  publish: () => void;
  label: string;
  busy: boolean;
  back: () => void;
  notices: ReactNode;
};
export function SellerCashbackExample({ store, terms, publish, label, busy, back, notices }: Props) {
  const [balance, setBalance] = useState("");
  const [selection, setSelection] = useState<CashbackSelection>({
    mode: "earn",
    amountMinor: null,
    withoutDiscounts: false,
  });
  const [lines, setLines] = useState<{ variantId: string; quantity: number }[]>();
  const [amountOpen, setAmountOpen] = useState(false);
  const [offersOpen, setOffersOpen] = useState(false);
  const editTrigger = useRef<HTMLElement | null>(null);
  const [currency, setCurrency] = useState<string>();
  const availableMinor = currency ? parseMinorInput(balance || "0", currency) : 0;
  const query = useSellerExample(store, terms, availableMinor ?? 0, selection, lines);
  const data = query.data;
  if (data?.cart.currency && currency !== data.cart.currency) setCurrency(data.cart.currency);
  const unit = data?.cart.currency ?? "RUB";
  const money = (value: number) => formatMinor(value, unit);
  const pending = query.isFetching || busy;
  return (
    <div className="[--tab-height:0]">
      <Screen
        template="checkout"
        header={<Header title="Пример корзины" onBack={back} />}
        footer={
          <Button
            full
            size="lg"
            loading={busy}
            disabled={
              pending ||
              !data?.cart.lines.length ||
              availableMinor === undefined ||
              query.isError ||
              data?.quote.needsConfirmation
            }
            onClick={publish}
          >
            {label}
          </Button>
        }
      >
        <p className="text-small text-muted-foreground">Это пример, заказ не создаётся</p>
        {query.isPending && <Card role="status">Рассчитываем пример…</Card>}
        {query.isError && (
          <Card role="alert">
            <p>Не удалось рассчитать пример. Условия сохранены.</p>
            <Button variant="secondary" onClick={() => void query.refetch()}>
              Повторить
            </Button>
          </Card>
        )}
        {data && (
          <>
            <Card>
              <h2 className="text-title-2">Ваш заказ</h2>
              {!data.cart.lines.length && (
                <p>Нет доступных товаров. Добавьте товары в магазине или выберите состав примера.</p>
              )}
              {data.cart.lines.map((line) => (
                <div key={line.variantId} className="flex items-center gap-3">
                  <ProductImage image={line.image ?? null} alt={line.name} className="size-16 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3 text-body">
                      <span>
                        {line.name} · {line.quantity} {line.unit}
                      </span>
                      <span className="shrink-0">{money(line.totalMinor ?? 0)}</span>
                    </div>
                    {line.oldPriceMinor && (
                      <p className="text-small text-muted-foreground">По акции · было {money(line.oldPriceMinor)}</p>
                    )}
                  </div>
                </div>
              ))}
            </Card>
            <Card>
              <ListItem title="Доступные предложения" subtitle="Автоматически" variant="compact" />
              {data.cart.adjustments.map((adjustment) => (
                <ListItem
                  key={`${adjustment.kind}:${adjustment.sourceId}`}
                  title={adjustment.label}
                  value={money(adjustment.amount)}
                  variant="compact"
                />
              ))}
              <Button full variant="secondary" onClick={() => setOffersOpen(true)}>
                Промокод или сертификат
              </Button>
              <div className="border-t border-border pt-3">
                <CashbackSection
                  sellerExample
                  quote={data.quote}
                  currency={unit}
                  pending={pending}
                  onConfirm={() =>
                    setSelection({
                      ...selection,
                      mode: data.quote.spendMinor > 0 ? "spend" : "earn",
                      amountMinor: data.quote.spendMinor > 0 ? data.quote.spendMinor : null,
                    })
                  }
                  onToggle={(checked) =>
                    setSelection({
                      ...selection,
                      mode: checked ? "spend" : "earn",
                      amountMinor: null,
                      withoutDiscounts: false,
                    })
                  }
                  onEdit={() => {
                    editTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
                    setAmountOpen(true);
                  }}
                />
              </div>
            </Card>
            <Card>
              <div className="flex items-center justify-between gap-3">
                <span>Товары</span>
                <span>{money(data.cart.totalMinor)}</span>
              </div>
              {data.quote.spendMinor > 0 && (
                <div className="flex items-center justify-between gap-3">
                  <span>Кэшбэк</span>
                  <span>−{money(data.quote.spendMinor)}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <span>Доставка</span>
                <span>{money(0)}</span>
              </div>
              <p className="text-small text-muted-foreground">В примере без доставки</p>
              <div className="border-t border-border pt-3">
                <div className="flex items-center justify-between gap-3 text-label">
                  <span>Итого</span>
                  <span>{money(data.totalMinor)}</span>
                </div>
              </div>
            </Card>
            {amountOpen && (
              <CashbackAmountSheet
                quote={data.quote}
                currency={unit}
                returnFocus={editTrigger}
                open={amountOpen}
                onClose={() => setAmountOpen(false)}
                pending={pending}
                onSave={(amountMinor) => {
                  setSelection({ ...selection, amountMinor, mode: "spend" });
                  setAmountOpen(false);
                }}
              />
            )}
          </>
        )}
        <Card>
          <h2 className="inline-flex items-center gap-2 text-title-3">
            <CashbackMark />
            Условия программы
          </h2>
          <div className="flex items-center justify-between gap-3">
            <span>Начислять</span>
            <span>{fromBasisPoints(terms.rateBps)}%</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Можно списать до</span>
            <span>{fromBasisPoints(terms.limitBps)}%</span>
          </div>
          <p className="text-small text-muted-foreground">Без срока · после получения и полной оплаты · без доставки</p>
        </Card>
        <Button full variant="secondary" onClick={back}>
          Вернуться к условиям
        </Button>
        {notices}
        <Sheet open={offersOpen} title="Предложения в примере" onOpenChange={setOffersOpen}>
          <div className="space-y-3">
            <p>
              В примере применяются доступные автоматические предложения. Личные предложения и коды покупателя не
              меняются.
            </p>
            <Button full onClick={() => setOffersOpen(false)}>
              Понятно
            </Button>
          </div>
        </Sheet>
      </Screen>
      <aside aria-label="Данные примера" className="mx-3 mb-6">
        <details className="space-y-3 rounded-xl border border-border p-3">
          <summary className="text-label">Данные примера · вне интерфейса покупателя</summary>
          <div className="space-y-3 pt-3">
            <Input
              label="Условный баланс"
              inputMode="decimal"
              value={balance}
              disabled={!currency}
              onChange={(e) => setBalance(e.target.value)}
              error={availableMinor === undefined ? "Укажите корректную сумму" : undefined}
            />
            {data?.catalog.map((item) => (
              <Input
                key={item.variantId}
                label={`${item.name} · ${item.unit}`}
                inputMode="numeric"
                type="number"
                min="0"
                max={item.stock ?? 999}
                value={(lines ?? data.cart.lines).find((line) => line.variantId === item.variantId)?.quantity ?? 0}
                onChange={(e) => {
                  const current = lines ?? data.cart.lines.map(({ variantId, quantity }) => ({ variantId, quantity }));
                  const quantity = Math.min(item.stock ?? 999, Math.max(0, Math.trunc(Number(e.target.value)) || 0));
                  setLines([
                    ...current.filter((line) => line.variantId !== item.variantId),
                    ...(quantity ? [{ variantId: item.variantId, quantity }] : []),
                  ]);
                }}
              />
            ))}
          </div>
        </details>
      </aside>
    </div>
  );
}
