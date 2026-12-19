import { buyerSessionEpoch } from "../../../shared/buyer-session-epoch";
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
  position = undefined;
  return value?.shop === shopKey && value.epoch === buyerSessionEpoch() ? value : undefined;
}

export type RailAnchor = { id: string; offset: number };

export function visibleTopupTile(node: HTMLElement): RailAnchor | undefined {
  const left = node.getBoundingClientRect().left;
  const tile = Array.from(node.children).find((child) => child.getBoundingClientRect().right > left);
  const id = tile?.getAttribute("data-product-id");
  if (tile && id) return { id, offset: tile.getBoundingClientRect().left - left };
}

export function alignTopupTile(node: HTMLElement, anchor?: RailAnchor) {
  if (!anchor) return;
  const tile = Array.from(node.children).find((child) => child.getAttribute("data-product-id") === anchor.id);
  if (tile) node.scrollLeft += tile.getBoundingClientRect().left - node.getBoundingClientRect().left - anchor.offset;
}
