import { z } from "zod";
import type { CatalogOffer, CatalogTile } from "./catalog";

export const topupReadInput = z.object({
  goal: z.string().max(160).optional(),
  product: z.string().min(1).max(120).optional(),
  offer: z.string().min(1).max(160).optional(),
  after: z.string().max(120).optional(),
  order: z.string().max(2420).optional(),
});

export type TopupGoal = {
  id: string;
  kind: "minimum" | "delivery" | "discount";
  thresholdMinor: number;
  baseMinor: number;
  missingMinor: number;
  label?: string;
  scopeName?: string;
  offer?: string;
  matchesCodeMinimum?: true;
  validUntil: number | null;
};

export type TopupTile = {
  tile: CatalogTile;
  offers: CatalogOffer[];
  variantCount: number;
};
