import { useNavigate } from "@tanstack/react-router";
import { bootstrap } from "../../../app/bootstrap";
import { formatMinor } from "../../../shared/money";
import { ListItem } from "../../../ui/ListItem";
import { useCashbackBalance } from "../api";
import { CashbackMark } from "./CashbackMark";

export function CashbackProfileLink({ confirmed }: { confirmed: boolean }) {
  const balance = useCashbackBalance(confirmed);
  const navigate = useNavigate();
  if (!bootstrap?.features.cashback || !confirmed) return null;
  const first = balance.isError ? undefined : balance.data?.pages[0];
  return (
    <ListItem
      title="Кэшбэк"
      icon={<CashbackMark />}
      subtitle={balance.isError ? "Не удалось загрузить" : first?.program.status === "paused" ? "На паузе" : undefined}
      value={
        first
          ? formatMinor(first.account.availableMinor, first.account.currency)
          : balance.isPending
            ? "Загрузка…"
            : "Повторить"
      }
      onClick={() => void navigate({ to: "/profile/cashback" })}
    />
  );
}
