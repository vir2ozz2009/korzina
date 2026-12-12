import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { Button } from "../../../ui/Button";
import { ContactSheet, startContactLogin } from "../../contact";
import { CabinetLogin, useCabinet } from "../../seller";
import { clearFavoriteAttempt } from "../attempt";
export function SessionLogin({ ready }: { ready: () => void }) {
  const [open, setOpen] = useState(false);
  if (location.pathname.startsWith("/seller/")) return <SellerLogin ready={ready} />;
  return (
    <>
      <Button
        onClick={() => {
          startContactLogin("link");
          setOpen(true);
        }}
      >
        Войти через Telegram
      </Button>
      {open && <ContactSheet mode="link" close={() => setOpen(false)} />}
    </>
  );
}
function SellerLogin({ ready }: { ready: () => void }) {
  const store = new URLSearchParams(location.search).get("store") ?? undefined;
  const cabinet = useCabinet(store),
    attempted = useRef(false),
    client = useQueryClient(),
    resume = useRef(ready),
    account = useRef(cabinet.data?.telegramId);
  resume.current = ready;
  const verified = useCallback(async () => {
    clearFavoriteAttempt("seller:");
    const r = await cabinet.refetch();
    if (!r.data || r.error) return;
    await client.invalidateQueries({ queryKey: ["seller-favorite", r.data.current?.slug, r.data.telegramId] });
    if (account.current === r.data.telegramId) resume.current();
  }, [cabinet.refetch, client]);
  return <CabinetLogin store={store} ready={verified} automaticLoginAttempted={attempted} />;
}
