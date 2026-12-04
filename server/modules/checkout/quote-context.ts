import { paymentSettingsInput } from "../../../src/shared/contracts/checkout";
import type { ShopEnv } from "../../shop/env";
import { currentSelection } from "../fulfillment/current-selection";
import { parseSelection, resolveFulfillment } from "../fulfillment/service";
import { checkoutPayments } from "./payment-settings";

type Shop = ShopEnv["Bindings"];
const paymentDefaults = { minimumMinor: 0, methods: [] };

export function contextFor(env: Shop, subject: string) {
  const regular = env.regularTelegram !== undefined;
  const context = env.storage.sql
    .exec<{
      receiving: string | null;
      phone: string | null;
      buyer_name: string | null;
      fulfillment: string | null;
      payments: string | null;
      regular_selection: string | null;
      regular_program: string | null;
      regular_enabled: number | null;
      regular_version: number | null;
      regular_period: 7 | 14 | 30 | null;
    }>(
      `SELECT c.receiving,c.phone,c.buyer_name,c.regular_selection,${regular ? "r.enabled" : "NULL"} AS regular_enabled,${regular ? "r.version" : "NULL"} AS regular_version,${regular ? "r.period" : "NULL"} AS regular_period,${regular ? "(SELECT value FROM settings WHERE key='regular_program')" : "NULL"} AS regular_program,(SELECT value FROM settings WHERE key='fulfillment') AS fulfillment,
     (SELECT value FROM settings WHERE key='purchase_payment') AS payments
     FROM (SELECT 1) LEFT JOIN carts c ON c.customer=? ${regular ? "LEFT JOIN regular_subscriptions r ON r.customer=c.customer" : ""}`,
      subject,
    )
    .one();
  const paymentSettings = checkoutPayments(
    paymentSettingsInput.parse(context.payments ? JSON.parse(context.payments) : paymentDefaults),
  );
  const settings = resolveFulfillment(context.fulfillment, env.features.maps);
  return {
    ...context,
    paymentSettings,
    selection: currentSelection(parseSelection(context.receiving), settings),
    settings,
  };
}
