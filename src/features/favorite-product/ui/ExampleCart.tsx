import { useState } from "react";
import { formatMinor, parseMinorInput } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Input } from "../../../ui/Input";
import { CashbackAmountSheet, CashbackSection } from "../../cashback";
import { type ExampleInput, useExample } from "../seller-api";
import { Prompt } from "./BuyerEntry";
import { dateAt, Row } from "./Conditions";
import { CompareExample, ExampleCode, ExampleOffers } from "./ExampleBenefits";
import { ExampleLines } from "./ExampleLines";
import { Feedback } from "./Feedback";
import type { ExampleProps } from "./SellerExample";
import { PublishSummary } from "./SellerParts";
import { SellerProducts } from "./SellerProducts";
export function ExampleCart({
  store,
  account,
  terms,
  program,
  initial,
  back,
  publish,
  busy,
  notices,
}: ExampleProps & { initial: ExampleInput["lines"] }) {
  const [lines, setLines] = useState(initial),
    [id, setId] = useState<string | null>(null),
    [selected, setSelected] = useState(false),
    [participates, setParticipates] = useState(true),
    [sheet, setSheet] = useState<"lines" | "choose" | "code" | "amount" | "offers" | "compare">();
  const [code, setCode] = useState(""),
    [receiving, setReceiving] = useState<"delivery" | "pickup">("delivery"),
    [balance, setBalance] = useState(""),
    [spend, setSpend] = useState(false),
    [amount, setAmount] = useState<number | null>(null);
  const [personalRateBps, setRate] = useState<number>();
  const [without, setWithout] = useState(false);
  const balanceMinor = parseMinorInput(balance || "0", program.currency);
  const input: ExampleInput = {
    terms,
    lines,
    selected,
    participates,
    productId: id,
    code,
    receiving,
    personalRateBps,
    cashback: { balanceMinor: balanceMinor ?? 0, spend, amountMinor: amount, withoutDiscounts: without },
  };
  const query = useExample(store, account, input);
  const data = query.data,
    money = (n: number) => formatMinor(n, program.currency);
  const close = () => setSheet(undefined);
  function change(variantId: string, quantity: number) {
    setLines((prev) => [
      ...prev.filter((l) => l.variantId !== variantId),
      ...(quantity ? [{ variantId, quantity }] : []),
    ]);
  }
  return (
    <>
      <p className="favorite-muted">
        Пример по черновику. Заказ не создаётся; покупки для участия{" "}
        {participates ? "условно выполнены" : "не выполнены"}.
      </p>
      <Button full variant="secondary" onClick={() => setSheet("lines")}>
        Товары в примере
      </Button>
      {query.error ? (
        <Feedback error={query.error} retry={() => void query.refetch()} />
      ) : !data ? (
        <Card aria-busy="true">Рассчитываем пример…</Card>
      ) : (
        <>
          <ExampleLines cart={data.cart} currency={program.currency} change={change} />
          <Card>
            <button
              type="button"
              className="favorite-text-link w-full"
              disabled={!data.canPickup || !data.canDeliver}
              onClick={() => setReceiving(data.receiving === "pickup" ? "delivery" : "pickup")}
            >
              Получение · {data.receiving === "delivery" ? "Доставка" : "Самовывоз"}
            </button>
            {data.offersEnabled && (
              <Button full variant="secondary" onClick={() => setSheet("offers")}>
                Доступные предложения · {personalRateBps ? "Моё личное предложение" : "Автоматически"}
              </Button>
            )}
            <Button full variant="secondary" onClick={() => setSheet("code")}>
              {code ? `Код: ${code}` : "Промокод или сертификат"}
            </Button>
          </Card>
          {!data.assignment && (
            <Prompt rate={terms.rateBps} tomorrow={terms.startMode === "next-day"} begin={() => setSheet("choose")}>
              {!data.participates ? <p className="favorite-muted">Условие покупок ещё не выполнено</p> : undefined}
            </Prompt>
          )}
          {data.quote && (
            <CashbackSection
              currency={program.currency}
              quote={data.quote}
              favoriteApplied={data.cart.adjustments.some((a) => a.kind === "favorite_product")}
              onCompare={() => setSheet("compare")}
              onRestore={() => {
                setWithout(false);
                setSpend(false);
                setAmount(null);
              }}
              onToggle={(v) => {
                setSpend(v);
                if (!v) setWithout(false);
                setAmount(null);
              }}
              onEdit={() => setSheet("amount")}
            />
          )}
          <Card>
            <Row name="Товары" value={money(data.cart.totalMinor)} />
            {!!data.quote?.spendMinor && <Row name="Списано кэшбэка" value={`−${money(data.quote.spendMinor)}`} />}
            <Row
              name="Доставка"
              value={
                data.deliveryMinor === null
                  ? "Согласуем после заказа"
                  : data.deliveryMinor
                    ? money(data.deliveryMinor)
                    : "Бесплатно"
              }
            />
            <Row name="Итого" value={money(data.totalMinor)} />
          </Card>
        </>
      )}
      <details>
        <summary className="favorite-text-link">Данные примера</summary>
        <div className="grid gap-3">
          <label>
            <input type="checkbox" checked={participates} onChange={(e) => setParticipates(e.target.checked)} /> Условие
            участия выполнено
          </label>
          {data?.assignment && (
            <>
              <p className="favorite-muted">
                {data.product?.name} · {dateAt(data.assignment.startAt, data.timeZone)} ·{" "}
                {data.assignment.endAt ? `до ${dateAt(data.assignment.endAt, data.timeZone)}` : "Без срока"}
              </p>
              <Button
                variant="secondary"
                onClick={() => {
                  setSelected(false);
                  setId(null);
                }}
              >
                Сбросить условный выбор
              </Button>
            </>
          )}
          {data?.quote && (
            <Input
              label="Условный баланс"
              inputMode="decimal"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
            />
          )}
        </div>
      </details>
      {notices}
      <Card className="favorite-summary">
        <h2 className="text-title-3">Условия черновика</h2>
        <PublishSummary
          example
          terms={terms}
          {...program}
          submit={publish}
          back={back}
          busy={busy || !data || balanceMinor === undefined}
        />
      </Card>
      {sheet === "offers" && (
        <ExampleOffers
          rate={personalRateBps}
          initial={terms.rateBps}
          close={close}
          save={(n) => {
            setRate(n);
            close();
          }}
        />
      )}
      {sheet === "compare" && data && (
        <CompareExample
          {...{ store, account, input, close }}
          base={data}
          apply={() => {
            setWithout(true);
            setAmount(null);
            setSpend(true);
            close();
          }}
        />
      )}
      {sheet === "lines" && (
        <SellerProducts
          {...{ store, account, close }}
          title="Товары в примере"
          selected={lines.map((l) => l.variantId)}
          packs
          onSelect={(v) => change(v, lines.some((l) => l.variantId === v) ? 0 : 1)}
        />
      )}
      {sheet === "choose" && (
        <SellerProducts
          {...{ store, account }}
          close={close}
          confirm={() => {
            setSelected(!!id);
            close();
          }}
          title="Выберите любимый товар"
          selected={id ? [id] : []}
          eligible={terms.assortment}
          single
          onSelect={setId}
        />
      )}
      {sheet === "code" && <ExampleCode {...{ code, setCode, close }} />}
      {sheet === "amount" && data?.quote && (
        <CashbackAmountSheet
          currency={program.currency}
          quote={data.quote}
          open
          onSave={(v) => {
            setSpend(true);
            setAmount(v);
            close();
          }}
          onClose={close}
        />
      )}
    </>
  );
}
