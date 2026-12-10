import { Wallet } from "lucide-react";
import { useToast } from "../../../app/shell/ToastProvider";
import type { QuoteResponse } from "../../../shared/contracts/checkout";
import type { PaymentOption } from "../../../shared/contracts/seller-payments";
import { Card } from "../../../ui/Card";
import { CopyField } from "../../../ui/CopyField";
import { TransferInstruction } from "./PaymentExtras";
import { ReceiptField } from "./ReceiptField";
import type { useReceipt } from "./useReceipt";

type Choice = Pick<
  PaymentOption,
  "id" | "name" | "description" | "instruction" | "details" | "imageSrc" | "requiresReceipt"
>;

export function PaymentMethods({
  choices,
  selected,
  select,
  receipt,
  busy,
  locked,
  quoteRevision,
  amount,
  quote,
}: {
  choices: Choice[] | undefined;
  selected: Choice | undefined;
  select: (id: string) => void;
  receipt: ReturnType<typeof useReceipt>;
  busy: boolean;
  locked: boolean;
  quoteRevision: string;
  amount?: string;
  quote?: QuoteResponse;
}) {
  const toast = useToast();
  if (!choices) return null;
  return (
    <Card id="c34-payment-block" tabIndex={-1} className="c34-payment">
      <h2 className="flex items-center gap-2.5 text-title-3">
        <Wallet size={22} className="shrink-0 text-primary-text" aria-hidden />
        Оплата
      </h2>
      {!choices.length && <p>Сейчас нет доступных способов оплаты</p>}
      <div className="c34-choices">
        {choices.map((item) => (
          <button
            type="button"
            key={item.id}
            disabled={busy}
            aria-pressed={item.id === selected?.id}
            className={item.id === selected?.id ? "selected" : ""}
            onClick={() => select(item.id)}
          >
            {item.name}
          </button>
        ))}
      </div>
      {selected && selected.id !== "cash" && (
        <div className="c34-transfer space-y-3">
          <h2 className="text-title-3">Оплатите переводом</h2>
          {amount && (
            <CopyField
              label="Сумма перевода"
              value={amount}
              onCopied={() => toast("Сумма скопирована")}
              onError={() => toast("Не удалось скопировать сумму")}
            />
          )}
          <TransferInstruction
            key={selected.imageSrc}
            instruction={selected.instruction}
            qrSrc={selected.imageSrc}
            details={selected.details}
          />
          {quoteRevision && (
            <ReceiptField quote={quote} quoteRevision={quoteRevision} receipt={receipt} locked={locked} />
          )}
        </div>
      )}
    </Card>
  );
}
