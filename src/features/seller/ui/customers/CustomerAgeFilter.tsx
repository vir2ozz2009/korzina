import { useState } from "react";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Chip } from "../../../../ui/Chip";
import { Input } from "../../../../ui/Input";
export function CustomerAgeFilter({ value, apply }: { value: string; apply: (value: string) => void }) {
  const [custom, setCustom] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  function choose(next: string) {
    setOpen(false);
    apply(next);
  }
  return (
    <section className="space-y-2">
      <p className="text-small text-muted-foreground">Не покупали более</p>
      <div className="flex flex-wrap gap-2">
        {["", "30", "60", "90"].map((days) => (
          <Chip key={days || "all"} selected={value === days} onClick={() => choose(days)}>
            {days ? `${days} дней` : "Все"}
          </Chip>
        ))}
        <Chip
          selected={!!value && !["30", "60", "90"].includes(value)}
          onClick={() => {
            setCustom(value);
            setError(false);
            setOpen(true);
          }}
        >
          Другой срок
        </Chip>
      </div>
      {value && <p>Более {value} календарных дней по времени магазина</p>}
      {open && (
        <Card>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (/^[1-9]\d*$/u.test(custom) && Number.isSafeInteger(Number(custom))) choose(custom);
              else setError(true);
            }}
          >
            <Input
              label="Количество дней"
              inputMode="numeric"
              value={custom}
              onChange={(event) => {
                setCustom(event.target.value);
                setError(false);
              }}
              error={
                error || (custom && (!/^[1-9]\d*$/u.test(custom) || !Number.isSafeInteger(Number(custom))))
                  ? "Укажите целое число дней больше нуля"
                  : undefined
              }
            />
            <div className="flex gap-2">
              <Button type="submit">Показать</Button>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Отмена
              </Button>
            </div>
          </form>
        </Card>
      )}
    </section>
  );
}
