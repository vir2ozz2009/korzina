import { useState } from "react";
import type { ContactLoginMode, TelegramBrowserAttempt } from "../../shared/telegram-browser-attempt";
import { Sheet } from "../../ui/Sheet";
import { LoginContent } from "./LoginContent";
export function ContactSheet({
  watchOrder,
  mode,
  resume,
  autoStart,
  close,
}: {
  watchOrder?: number;
  autoStart?: boolean;
  mode: ContactLoginMode;
  resume?: TelegramBrowserAttempt;
  close: () => void;
}) {
  const [merge, setMerge] = useState(false);
  const [phone, setPhone] = useState(mode === "phone");
  return (
    <Sheet
      form
      title={
        merge
          ? "Объединить профили?"
          : mode === "link"
            ? "Подключить Telegram"
            : phone
              ? "Телефон для заказа"
              : "Войти в магазин"
      }
      open
      onOpenChange={(open) => {
        if (!open) {
          setMerge(false);
          close();
        }
      }}
    >
      <LoginContent
        autoStart={autoStart}
        watchOrder={watchOrder}
        initial={mode}
        resume={resume}
        setMergeTitle={setMerge}
        setPhoneTitle={setPhone}
        close={close}
      />
    </Sheet>
  );
}
