import type { CustomerRef } from "../../../../shared/contracts/customer";
import { Avatar } from "../../../../ui/Avatar";
import { customerDetails } from "./customerDetails";
import { TelegramContact } from "./TelegramContact";

type Item = Pick<CustomerRef, "id" | "displayName" | "phone" | "confirmed" | "telegramUsername"> & {
  inProgress?: number;
  lastOrderAt?: string;
};
export function CustomerRow({
  item,
  timeZone,
  selecting,
  checked,
  all,
  open,
  select,
}: {
  item: Item;
  timeZone: string;
  selecting: boolean;
  checked: boolean;
  all: boolean;
  open: () => void;
  select: (checked: boolean) => void;
}) {
  const content = (
    <>
      <Avatar name={item.displayName} />
      <span className="min-w-0">
        <span className="block text-label wrap-anywhere">{item.displayName}</span>
        <span className="block text-small text-muted-foreground">{customerDetails(item, timeZone)}</span>
      </span>
    </>
  );
  return (
    <div className="flex items-center rounded-xl bg-card p-3">
      {selecting ? (
        <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
          <input type="checkbox" checked={checked} disabled={all} onChange={(event) => select(event.target.checked)} />
          {content}
        </label>
      ) : (
        <button type="button" className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left" onClick={open}>
          {content}
        </button>
      )}
      <TelegramContact username={item.telegramUsername} />
    </div>
  );
}
