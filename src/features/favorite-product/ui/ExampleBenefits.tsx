import { useState } from "react";
import { fromBasisPoints, toBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Input } from "../../../ui/Input";
import { Sheet } from "../../../ui/Sheet";
import { Radios } from "./SellerFields";
export function ExampleOffers({
  rate,
  initial,
  save,
  close,
}: {
  rate?: number;
  initial: number;
  save: (value?: number) => void;
  close: () => void;
}) {
  const [personal, setPersonal] = useState(!!rate),
    [text, setText] = useState(String(fromBasisPoints(rate ?? initial)));
  const n = toBasisPoints(text);
  const valid = /^\d+(?:[.,]\d{1,2})?$/u.test(text) && n > 0 && n <= 10000;
  return (
    <Sheet
      open
      title="Доступные предложения"
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <p>Существующий выбор личного предложения сохраняется при выборе любимого товара.</p>
      <Radios
        title="Предложение для примера"
        labels={["Автоматически", "Моё личное предложение"]}
        second={personal}
        change={setPersonal}
      />
      {personal && (
        <Input label="Условная скидка, %" value={text} inputMode="decimal" onChange={(e) => setText(e.target.value)} />
      )}
      <Button full disabled={personal && !valid} onClick={() => save(personal ? n : undefined)}>
        Готово
      </Button>
    </Sheet>
  );
}
export function ExampleCode({
  code,
  setCode,
  close,
}: {
  code: string;
  setCode: (text: string) => void;
  close: () => void;
}) {
  return (
    <Sheet
      open
      title="Промокод или сертификат"
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <Input label="Код" value={code} onChange={(e) => setCode(e.target.value)} />
      <Button full onClick={close}>
        Готово
      </Button>
    </Sheet>
  );
}
