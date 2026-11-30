import { useToast } from "../../../../app/shell/ToastProvider";
import type { CustomerRef } from "../../../../shared/contracts/customer";
import { Avatar } from "../../../../ui/Avatar";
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
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <span>Телефон</span>
        {person.phone ? (
          <button
            type="button"
            className="min-h-11 text-primary-text"
            aria-label="Скопировать телефон"
            onClick={() => {
              if (!navigator.clipboard) return toast("Не удалось скопировать телефон");
              void navigator.clipboard.writeText(person.phone ?? "").then(
                () => toast("Телефон скопирован"),
                () => toast("Не удалось скопировать телефон"),
              );
            }}
          >
            {person.phone}
          </button>
        ) : (
          <span>Телефон не указан</span>
        )}
      </div>
      {!person.confirmed && <p>Личные предложения доступны после входа покупателя через Telegram</p>}
    </Card>
  );
}
