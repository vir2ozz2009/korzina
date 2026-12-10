import { Check } from "lucide-react";
import { useState } from "react";
import { Card } from "../../../ui/Card";
import { ContactSheet, PhoneForm, type useContact } from "../../contact";

export function CheckoutContact({
  contact,
  busy,
  open,
  close,
}: {
  contact: ReturnType<typeof useContact>["data"];
  busy: boolean;
  open: boolean;
  close: () => void;
}) {
  const [phoneOpen, setPhoneOpen] = useState(false);
  return (
    <>
      <Card id="c34-login-block" className="c34-contact">
        {contact?.telegramLinked ? (
          <div className="c34-icon-line">
            <Check size={22} />
            <p className="text-label">Вы вошли через Telegram</p>
          </div>
        ) : phoneOpen && contact ? (
          <PhoneForm contact={contact} close={() => setPhoneOpen(false)} />
        ) : contact?.phone ? (
          <>
            <h2 className="text-title-3">Телефон</h2>
            <div className="c34-contact-row">
              <p>{contact.phone}</p>
              <button type="button" className="c34-link" disabled={busy} onClick={() => setPhoneOpen(true)}>
                Изменить
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-meta">Войдите, чтобы магазин мог связаться с вами</p>
            <button
              type="button"
              className="text-small text-muted-foreground underline"
              disabled={busy}
              onClick={() => setPhoneOpen(true)}
            >
              У меня нет Telegram
            </button>
          </>
        )}
      </Card>
      <ContactSheet mode={open ? "telegram" : undefined} autoStart close={close} />
    </>
  );
}
