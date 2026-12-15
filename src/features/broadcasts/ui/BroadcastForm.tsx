import { ChevronRight, Send } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { type BroadcastInput, broadcastText } from "../../../shared/contracts/broadcasts";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Input } from "../../../ui/Input";
import { ProductImage } from "../../../ui/ProductImage";
import { Radio } from "../../../ui/Radio";
import { TextArea } from "../../../ui/TextArea";
import type { BroadcastProduct } from "../api";

export function BroadcastForm({
  input,
  set,
  target,
  setTarget,
  selected,
  attempted,
  unavailable,
  pickerTrigger,
  pick,
  photo,
  test,
  disabled,
  busy,
  testError,
  botUrl,
  locked = false,
}: {
  input: BroadcastInput;
  set: (next: BroadcastInput) => void;
  target: string;
  setTarget: (value: string) => void;
  selected?: BroadcastProduct;
  attempted: boolean;
  unavailable: boolean;
  pickerTrigger: RefObject<HTMLButtonElement | null>;
  pick: () => void;
  photo: ReactNode;
  test: () => void;
  disabled: boolean;
  busy: boolean;
  testError: boolean;
  botUrl?: string | null;
  locked?: boolean;
}) {
  const count = broadcastText(input).length;
  const textError =
    count > 1024
      ? "Сообщение длиннее 1024 символов"
      : attempted && !input.text.trim()
        ? "Добавьте текст сообщения"
        : "";
  return (
    <Card className="b144-form grid gap-4 [&>*]:my-0">
      <div className="b144-photo-row flex items-center gap-4">{photo}</div>
      <Input
        disabled={locked}
        label="Заголовок"
        placeholder="По желанию"
        value={input.title}
        onChange={(e) => set({ ...input, title: e.target.value })}
      />
      <div className="b144-message-field relative [&_textarea]:block [&_textarea]:max-h-28 [&>div>p:empty]:hidden">
        <TextArea
          disabled={locked}
          label="Текст сообщения"
          placeholder="Что нового в магазине?"
          value={input.text}
          onChange={(e) => set({ ...input, text: e.target.value })}
          error={textError || undefined}
        />
        <p
          className={`b144-counter mt-1 text-right text-body ${count > 1024 ? "text-status-danger-foreground" : "text-muted-foreground"}`}
          aria-live="polite"
        >
          {count} / 1024
        </p>
      </div>
      <fieldset disabled={locked}>
        <legend className="text-label">Кнопка в сообщении</legend>
        <Radio name="target" label="Открыть магазин" checked={target === "shop"} onChange={() => setTarget("shop")} />
        <Radio
          name="target"
          label="Открыть товар"
          checked={target === "product"}
          onChange={() => {
            setTarget("product");
            if (!input.productId && !selected) pick();
          }}
        />
      </fieldset>
      {target === "product" && (
        <>
          <button
            type="button"
            disabled={locked}
            ref={pickerTrigger}
            onClick={pick}
            className="b144-product-row flex min-h-16 w-full items-center gap-3 rounded-md bg-input p-2 text-left [&>img]:size-12 [&>img]:shrink-0 [&>span]:grid [&>span]:min-w-0 [&>span]:flex-1 [&>span]:gap-1 [&_strong]:text-body [&_small]:text-body [&_small]:text-muted-foreground [&>svg]:shrink-0"
            aria-invalid={unavailable || (attempted && !input.productId) || undefined}
          >
            <ProductImage
              image={selected?.image ?? null}
              alt=""
              className="size-12 shrink-0 rounded-md bg-transparent"
            />
            <span>
              <strong>{selected?.name || "Выбрать товар"}</strong>
              {selected && <small>{selected.detail}</small>}
            </span>
            <ChevronRight size={20} />
          </button>
          {(unavailable || (attempted && !input.productId)) && (
            <p role="alert" className="text-small text-status-danger-foreground">
              {unavailable ? "Товар больше недоступен. Выберите другой." : "Выберите товар"}
            </p>
          )}
        </>
      )}
      <Button full variant="secondary" icon={<Send size={18} />} disabled={disabled} loading={busy} onClick={test}>
        Прислать себе в Telegram
      </Button>
      {testError && (
        <div role="alert" className="b144-error grid gap-2 text-meta text-status-danger-foreground">
          <p>Не удалось отправить. Откройте бота и попробуйте ещё раз</p>
          {botUrl && (
            <Button variant="secondary" onClick={() => window.open(botUrl, "_blank", "noopener,noreferrer")}>
              Открыть бота
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
