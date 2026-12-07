import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { Avatar } from "../../../../ui/Avatar";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { sellerCustomerUrl } from "../../customer-api";
import { sellerHttp } from "../../http";
export function SingleOfferResult({
  name,
  store,
  id,
  notification: initial,
  fresh,
  close,
}: {
  name: string;
  store: string;
  id: string;
  notification: string;
  fresh: () => void;
  close: () => void;
}) {
  const query = useQuery({
    queryKey: ["seller-personal-offers", store, "notification", id],
    retry: false,
    initialData: { notification: initial },
    queryFn: async (): Promise<{ notification: string }> =>
      (await sellerHttp(sellerCustomerUrl(store, `personal-offers/${encodeURIComponent(id)}`))).json(),
  });
  const notification = query.data.notification;
  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-center gap-2">
          <Check size={22} className="text-status-success-foreground" />
          <h2 className="text-title-3">Предложение выдано: 1</h2>
        </div>
      </Card>
      <section className="notify-results space-y-3" aria-label="Результат отправки по получателям">
        <h2 className="text-title-3">Уведомления в Telegram</h2>
        <Card>
          <div className="flex items-center gap-3">
            <Avatar name={name} />
            <p className="text-body-lg">{name}</p>
          </div>
          <p className="text-small text-muted-foreground">Предложение выдано</p>
          <p className={`text-label ${notification === "Отправлено" ? "text-status-success-foreground" : ""}`}>
            {notification}
          </p>
        </Card>
      </section>
      <Button
        full
        size="lg"
        onClick={() => {
          fresh();
        }}
      >
        Новая выдача
      </Button>
      <Button full variant="secondary" onClick={close}>
        Готово
      </Button>
    </div>
  );
}
