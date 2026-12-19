import { type RefObject, useLayoutEffect, useRef } from "react";
import { buyerSessionEpoch } from "../../../shared/buyer-session-epoch";
import type { TopupTile } from "../../../shared/contracts/cart-topup";
import { shopKey } from "../../../shared/shop-api";

type Position = {
  shop: string;
  epoch: number;
  goal: string;
  ids: string[];
  left: number;
  top: number;
};
let position: Position | undefined;

export function saveTopupPosition(value: Omit<Position, "shop" | "epoch">) {
  position = { ...value, shop: shopKey, epoch: buyerSessionEpoch() };
}

export function takeTopupPosition() {
  const value = position;
  return value?.shop === shopKey && value.epoch === buyerSessionEpoch() ? value : undefined;
}

type RailAnchor = { id: string; offset: number };

function visibleTopupTile(node: HTMLElement): RailAnchor | undefined {
  const left = node.getBoundingClientRect().left;
  const tile = Array.from(node.children).find((child) => child.getBoundingClientRect().right > left);
  const id = tile?.getAttribute("data-product-id");
  if (tile && id) return { id, offset: tile.getBoundingClientRect().left - left };
}

function alignTopupTile(node: HTMLElement, anchor?: RailAnchor) {
  if (!anchor) return;
  const tile = Array.from(node.children).find((child) => child.getAttribute("data-product-id") === anchor.id);
  if (tile) node.scrollLeft += tile.getBoundingClientRect().left - node.getBoundingClientRect().left - anchor.offset;
}

export function useRailPosition(
  rail: RefObject<HTMLDivElement | null>,
  products: TopupTile[] | undefined,
  goal: string,
  restoring: Position | undefined,
) {
  const anchor = useRef<RailAnchor | undefined>(undefined);
  const restored = useRef(false);
  useLayoutEffect(() => {
    const node = rail.current;
    if (!node || !products) return;
    alignTopupTile(node, anchor.current);
    if (!restored.current && restoring) {
      restored.current = true;
      if (position === restoring) position = undefined;
      if (restoring.goal === goal) node.scrollLeft = restoring.left;
      requestAnimationFrame(() => window.scrollTo({ top: restoring.top, behavior: "instant" }));
    }
  }, [goal, products, rail, restoring]);
  return (event: React.UIEvent<HTMLDivElement>) => {
    anchor.current = visibleTopupTile(event.currentTarget);
  };
}
