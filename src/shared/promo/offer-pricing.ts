import { cartTotals } from "../cart-totals";
import type { Cart } from "../contracts/cart";
import { addMinor, multiplyMinor } from "../money";
import { assess } from "./assess";
import type { calculatePromo } from "./calculate";
import { priceDelivery } from "./delivery-calculation";
export function priceOfferCart(...args: [...Parameters<typeof calculatePromo>, typeof calculatePromo]): Cart {
  const [cart, candidates, buyer, label, code, components, delivery, selectedPersonalId, minimumMinor, calculate] =
    args;
  const offers = cart.lines.filter((line) => !!line.offer),
    ordinary = cart.lines.filter((line) => !line.offer);
  const priced = calculate(
    { ...cart, ...cartTotals(ordinary), delivery: undefined },
    candidates,
    buyer,
    label,
    code,
    components,
    delivery,
    selectedPersonalId,
    minimumMinor,
  );
  const totals = cartTotals([...priced.lines, ...offers]);
  const offerMinor = addMinor(
    ...offers.filter((line) => line.available).map((line) => multiplyMinor(line.priceMinor, line.quantity)),
  );
  return priceDelivery(
    {
      ...priced,
      lines: totals.lines,
      count: totals.count,
      totalMinor: addMinor(priced.totalMinor, offerMinor),
      itemsMinor: addMinor(priced.itemsMinor ?? cartTotals(ordinary).totalMinor, offerMinor),
    },
    candidates,
    buyer,
    code,
    delivery,
    assess,
  );
}
