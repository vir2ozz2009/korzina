import { Button } from "../../../ui/Button";

export function CartSignIn({ onTelegram }: { onTelegram?: () => void }) {
  return (
    <section className="c34-guest-benefit" aria-label="Вход в магазин">
      <Button size="md" variant="soft" disabled={!onTelegram} onClick={onTelegram}>
        Войти через Telegram
      </Button>
      <p className="text-small text-muted-foreground">Личные скидки и кэшбэк</p>
    </section>
  );
}
