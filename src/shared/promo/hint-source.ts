import type { Cart } from "../contracts/cart";
import type { Buyer, Candidate } from "./calculate";

export const hintSource = Symbol("hintSource");
export type PromoHint = NonNullable<NonNullable<Cart["promo"]>["hint"]> & { [hintSource]?: string };
export type DeliveryPrice = NonNullable<Cart["delivery"]> & { [hintSource]?: string };

export type TopupPricing = {
  candidates: Candidate[];
  buyer: Buyer;
  code: string | null;
  project: (cart: Cart) => Cart;
  complex: boolean;
};
