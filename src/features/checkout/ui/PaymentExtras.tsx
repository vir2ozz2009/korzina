import { HelpCircle } from "lucide-react";
import { useState } from "react";
import { useToast } from "../../../app/shell/ToastProvider";
import { Button } from "../../../ui/Button";
import { CopyField } from "../../../ui/CopyField";
import { ListItem } from "../../../ui/ListItem";
import { Sheet } from "../../../ui/Sheet";
import { SkeletonBlock } from "../../../ui/SkeletonBlock";

import { useShopContacts } from "../api";

function QrImage({ src, preview = false }: { src: string; preview?: boolean }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <div className="space-y-2">
      <p role="alert">Не удалось загрузить QR</p>
      <Button variant="secondary" onClick={() => setFailed(false)}>
        Повторить
      </Button>
    </div>
  ) : (
    <img
      src={src}
      alt="QR для перевода"
      onError={() => setFailed(true)}
      className={`max-w-full rounded-lg object-contain ${preview ? "size-36" : "mx-auto max-h-[45dvh]"}`}
    />
  );
}

export function TransferInstruction({
  instruction,
  qrSrc,
  details,
}: {
  instruction?: string;
  qrSrc?: string;
  details?: string;
}) {
  const [qr, setQr] = useState(false);
  const toast = useToast();
  return (
    <div className="space-y-3">
      {qrSrc && (
        <>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button variant="secondary" onClick={() => setQr(true)}>
              Показать QR
            </Button>
          </div>
          <Sheet title="QR для перевода" open={qr} onOpenChange={setQr}>
            {qr && (
              <div className="space-y-3">
                <QrImage src={qrSrc} />
                <a
                  href={qrSrc}
                  target="_blank"
                  rel="noreferrer"
                  download
                  className="block py-3 text-center text-label text-primary-strong underline"
                >
                  Сохранить QR
                </a>
              </div>
            )}
          </Sheet>
        </>
      )}
      {details && instruction && <p className="whitespace-pre-wrap text-small">{instruction}</p>}
      {(details || instruction) && (
        <CopyField
          label="Реквизиты для перевода"
          value={details || instruction || ""}
          onCopied={() => toast("Реквизиты скопированы")}
          onError={() => toast("Не удалось скопировать реквизиты")}
        />
      )}
    </div>
  );
}

export function ShopContacts({ enabled }: { enabled: boolean }) {
  const query = useShopContacts(enabled);
  if (query.isPending) return <SkeletonBlock className="h-14" />;
  if (query.isError && !query.data)
    return (
      <div className="space-y-2">
        <p role="alert">Не удалось загрузить контакты</p>
        <Button full variant="secondary" loading={query.isFetching} onClick={() => void query.refetch()}>
          Повторить
        </Button>
      </div>
    );
  if (!query.data?.length) return <p>Контакты магазина пока недоступны</p>;
  return query.data.map((contact) => <ListItem key={contact.href} title={contact.title} href={contact.href} />);
}

export function PaymentHelp({ label = "Помощь с заказом" }: { label?: string }) {
  const [open, setOpen] = useState(false);
  const contacts = useShopContacts(true);
  const only = contacts.data?.length === 1 ? contacts.data[0] : undefined;
  if (only)
    return (
      <a id="checkout-help" className="c34-help" href={only.href}>
        <HelpCircle size={20} />
        {label}
      </a>
    );
  return (
    <>
      <Button id="checkout-help" full variant="ghost" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Sheet title={label} open={open} onOpenChange={setOpen}>
        {open && <ShopContacts enabled={open} />}
      </Sheet>
    </>
  );
}
