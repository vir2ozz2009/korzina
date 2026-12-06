import { z } from "zod";

export const homeSections = z.strictObject({ categories: z.boolean(), collections: z.boolean() });
export type HomeSections = z.infer<typeof homeSections>;
export const saveHomeSections = z.strictObject({
  sections: homeSections,
  expectedRevision: z.number().int().nonnegative(),
});
