import { useToast } from "../../../../app/shell/ToastProvider";
import type { CustomerRef } from "../../../../shared/contracts/customer";
import { Avatar } from "../../../../ui/Avatar";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { TelegramContact } from "./TelegramContact";

export function CustomerContact({ person }: { person: CustomerRef }) {
  const toast = useToast();
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Avatar name={person.displayName} />
        <div className="min-w-0">
          <h2 className="text-title-2 wrap-anywhere">{person.displayName}</h2>
          <p className="text-small text-muted-foreground">#{person.id.slice(0, 6)}</p>
          <TelegramContact username={person.telegramUsername} />
        </div>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span>Телефон</span>
        <span>{person.phone ?? "Телефон не указан"}</span>
      </div>
      {person.phone && (
        <Button
          variant="soft"
          onClick={() => {
            if (!navigator.clipboard) {
              toast("Не удалось скопировать телефон");
              return;
            }
            void navigator.clipboard.writeText(person.phone ?? "").then(
              () => toast("Телефон скопирован"),
              () => toast("Не удалось скопировать телефон"),
            );
          }}
        >
          Скопировать телефон
        </Button>
      )}
      <p>{person.confirmed ? "Telegram подключён" : "Покупатель не подтвердил Telegram"}</p>
      {!person.confirmed && <p>Личные предложения доступны после входа покупателя через Telegram</p>}
    </Card>
  );
}
