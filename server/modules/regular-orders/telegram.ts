import { signalBuyerPricing } from "../order-chat/live";
import { disableRegular, subscription } from "./service";
export function disableFromTelegram(ctx: DurableObjectState, telegramId: string, token: string) {
  if (!/^[1-9][0-9]{0,15}$/.test(telegramId)) return false;
  return ctx.storage.transactionSync(() => {
    const customer = `telegram:${telegramId}`,
      row = subscription(ctx.storage, customer);
    if (!row || row.token !== token) return false;
    disableRegular(ctx.storage, customer);
    signalBuyerPricing(ctx, customer);
    return true;
  });
}
