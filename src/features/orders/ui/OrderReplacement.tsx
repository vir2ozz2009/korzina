import { useState } from "react";
import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import type { CompositionAnswer, CompositionLine, OrderLine } from "../../../shared/contracts/order-changes";
import { formatChatDate, shopDateTime } from "../../../shared/datetime";
import { errorKind, HttpError } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { shopTimeZone } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { ProductImage } from "../../../ui/ProductImage";
import { Sheet } from "../../../ui/Sheet";
import { useAnswerComposition } from "../../order-changes";

export function OrderReplacement({ order }: { order: BuyerOrder }) {
  const change = order.composition;
  const mutation = useAnswerComposition(order.number);
  const [confirm, setConfirm] = useState<{ lineId: string; line: OrderLine }>();
  const pending = change?.lines.filter((line) => line.status === "pending") ?? [];
  const unknown = !!mutation.error && errorKind(mutation.error) === "retry";
  const stale =
    mutation.error instanceof HttpError &&
    mutation.error.status === 409 &&
    mutation.error.code !== "QUOTE_CHANGED" &&
    mutation.variables?.expectedVersion === order.version;
  const respond = (line: CompositionLine, decision: CompositionAnswer["decision"], confirmedLineMinor?: number) => {
    if (!change || mutation.isPending) return;
    mutation.mutate(
      {
        changeId: change.id,
        expectedVersion: order.version,
        lineId: line.id,
        decision,
        ...(confirmedLineMinor === undefined ? {} : { confirmedLineMinor }),
      },
      {
        onSuccess: () => setConfirm(undefined),
        onError: (error) => {
          if (error instanceof HttpError && error.code === "QUOTE_CHANGED") {
            const details = error.details as { line?: OrderLine } | undefined;
            if (details?.line) setConfirm({ lineId: line.id, line: details.line });
          }
        },
      },
    );
  };
  if (!pending.length || !change?.expiresAt) return null;
  const expires = shopDateTime(change.expiresAt, shopTimeZone);
  const today = shopDateTime(Date.now(), shopTimeZone).date;
  return (
    <section className="replacement-banner" id="r5-proposal" tabIndex={-1} data-r5-replacement>
      <div>
        <h2>Магазин предлагает замену</h2>
        <p>
          Ответьте до{" "}
          {expires.date === today
            ? expires.time
            : `${formatChatDate(change.expiresAt, shopTimeZone, today)}, ${expires.time}`}{" "}
          — иначе уберём из заказа
        </p>
      </div>
      {pending.map((line) => (
        <div className="replacement-line" key={line.id}>
          <div className="product-line">
            <span className="photo-box size-12">
              <ProductImage image={line.after?.image ?? null} alt="" sizes="48px" className="size-full" />
            </span>
            <div className="replacement-copy">
              <del>
                {line.before?.name}
                {line.before?.unit && !line.before.name.includes(line.before.unit) ? `, ${line.before.unit}` : ""}
                {line.before && ` · ${formatMinor(line.before.totalMinor, order.currency)}`}
              </del>
              <strong>
                {line.after?.name}
                {line.after?.unit && !line.after.name.includes(line.after.unit) ? `, ${line.after.unit}` : ""}
                {line.after && ` · ${formatMinor(line.after.totalMinor, order.currency)}`}
              </strong>
            </div>
          </div>
          <div className="answer-actions">
            <Button
              variant="secondary"
              disabled={mutation.isPending || unknown || stale || !!confirm}
              onClick={() => respond(line, "decline")}
            >
              Убрать
            </Button>
            <Button
              disabled={mutation.isPending || unknown || stale || !!confirm}
              loading={mutation.isPending && mutation.variables?.lineId === line.id}
              onClick={() => respond(line, "accept")}
            >
              Принять
            </Button>
          </div>
        </div>
      ))}
      <p>Доплата — после ответа: сумма может измениться</p>
      {mutation.error && !confirm && <p role="alert">{mutation.error.message}</p>}
      {unknown && (
        <Button variant="secondary" onClick={() => mutation.variables && mutation.mutate(mutation.variables)}>
          Проверить ответ
        </Button>
      )}
      {confirm && (
        <Sheet
          open
          title="Цена изменилась"
          onOpenChange={(open) => {
            if (!open && !mutation.isPending) setConfirm(undefined);
          }}
        >
          <p>
            {confirm.line.name} · {formatMinor(confirm.line.totalMinor, order.currency)}
          </p>
          <Button
            full
            loading={mutation.isPending}
            onClick={() => {
              const line = pending.find((l) => l.id === confirm.lineId);
              if (line) respond(line, "accept", confirm.line.totalMinor);
            }}
          >
            Принять новую цену
          </Button>
          <Button full variant="secondary" disabled={mutation.isPending} onClick={() => setConfirm(undefined)}>
            Назад
          </Button>
        </Sheet>
      )}
    </section>
  );
}
