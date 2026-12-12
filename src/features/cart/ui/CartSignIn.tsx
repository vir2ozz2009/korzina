import { Send } from "lucide-react";
import { Button } from "../../../ui/Button";
import { PhoneExit } from "../../contact";

export function CartSignIn({ onTelegram }: { onTelegram?: () => void }) {
  if (!onTelegram)
    return (
      <section className="c34-guest-benefit" aria-label="Вход в магазин">
        <Button size="md" variant="soft" disabled>
          Войти через Telegram
        </Button>
        <p className="text-small text-muted-foreground">Личные скидки и кэшбэк</p>
      </section>
    );
  return (
    <section className="b1-telegram-block" aria-label="Вход в магазин">
      <Button full icon={<Send size={18} />} size="md" variant="soft" disabled={!onTelegram} onClick={onTelegram}>
        Войти через Telegram
      </Button>
      <p className="text-small text-muted-foreground text-center">Личные скидки и кэшбэк</p>
      <PhoneExit />
    </section>
  );
}
