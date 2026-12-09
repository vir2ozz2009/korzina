import { useState } from "react";
import type { ReceivingMethod } from "../../../../shared/contracts/receiving-time";
import type { SaveReceivingPause } from "../../../../shared/contracts/seller-receiving";
import { shopDateTime } from "../../../../shared/datetime";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Chip } from "../../../../ui/Chip";
import { Sheet } from "../../../../ui/Sheet";
import { Switch } from "../../../../ui/Switch";
import { TextArea } from "../../../../ui/TextArea";
import type { PauseData } from "../../settings-api";

const labels = { pickup: "Самовывоз", delivery: "Доставка" } as const;
const terms = [
  ["hour", "На 1 час"],
  ["day", "До конца дня"],
  ["manual", "Пока не включу"],
] as const;
export function PauseSheet({
  data,
  available,
  busy,
  error,
  close,
  submit,
}: {
  data: PauseData;
  available: ReceivingMethod[];
  busy: boolean;
  error?: string;
  close: () => void;
  submit: (input: SaveReceivingPause) => void;
}) {
  const [scope, setScope] = useState<ReceivingMethod | "all">("all");
  const [term, setTerm] = useState<(typeof terms)[number][0]>("hour");
  const [showBanner, setShowBanner] = useState(true);
  const [message, setMessage] = useState("");
  const methods = scope === "all" ? available : available.filter((method) => method === scope);
  const all = data.methods.every(({ method, pause }) => pause || methods.includes(method));
  const working = available.find((method) => !methods.includes(method));
  const expires =
    term === "hour" ? shopDateTime(Date.now() + 3_600_000, data.timeZone).time : term === "day" ? "00:00" : undefined;
  const title = all
    ? "Магазин временно не принимает заказы"
    : methods[0] === "delivery"
      ? "Доставка временно недоступна"
      : "Самовывоз временно недоступен";
  return (
    <Sheet
      open
      title="Приостановить приём"
      onOpenChange={(next) => {
        if (!next && !busy) close();
      }}
    >
      <p className="text-label">Что остановить?</p>
      <div className="flex flex-wrap gap-2">
        {available.length > 1 && (
          <Chip disabled={busy} selected={scope === "all"} onClick={() => setScope("all")}>
            Всё
          </Chip>
        )}
        {available.map((method) => (
          <Chip
            key={method}
            disabled={busy}
            selected={scope === method || available.length === 1}
            onClick={() => setScope(method)}
          >
            {labels[method]}
          </Chip>
        ))}
      </div>
      <p className="text-label">На сколько?</p>
      <div className="flex flex-wrap gap-2">
        {terms.map(([id, label]) => (
          <Chip key={id} disabled={busy} selected={term === id} onClick={() => setTerm(id)}>
            {label}
          </Chip>
        ))}
      </div>
      <Switch
        label="Показывать плашку на витрине"
        checked={showBanner}
        disabled={busy}
        onChange={(event) => setShowBanner(event.target.checked)}
      />
      {showBanner && (
        <TextArea
          label="Сообщение покупателям"
          placeholder="Необязательно"
          maxLength={140}
          value={message}
          disabled={busy}
          onChange={(event) => setMessage(event.target.value)}
        />
      )}
      <Card>
        <p className="text-small text-muted-foreground">Покупатель увидит:</p>
        <p>
          {showBanner
            ? `${title}${expires ? ` до ${expires}` : ""}${message ? `. ${message}` : ""}${working ? `. ${labels[working]} работает` : ""}`
            : all
              ? "Магазин сейчас не принимает заказы"
              : `${methods[0] ? labels[methods[0]] : ""} · Сейчас недоступно`}
        </p>
      </Card>
      {error && <p role="alert">{error}</p>}
      <Button
        full
        loading={busy}
        disabled={!methods.length}
        onClick={() => submit({ action: "pause", methods, term, showBanner, message, expectedRevision: data.revision })}
      >
        Приостановить
      </Button>
    </Sheet>
  );
}
