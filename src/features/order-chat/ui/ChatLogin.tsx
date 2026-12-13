import { MessageCircle } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "../../../ui/EmptyState";
import { ContactSheet, PhoneExit, startContactLogin } from "../../contact";

const messageIcon = <MessageCircle size={48} aria-hidden />;
export function ChatLogin({ retry, seller }: { retry: () => void; seller: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <EmptyState
        title={seller ? "Войдите, чтобы открыть переписку" : "Войдите, чтобы читать сообщения"}
        icon={seller ? undefined : messageIcon}
        action="Войти"
        onAction={() => {
          startContactLogin();
          setOpen(true);
        }}
      />
      <PhoneExit />
      <ContactSheet
        mode={open ? "telegram" : undefined}
        close={() => {
          setOpen(false);
          retry();
        }}
      />
    </>
  );
}
