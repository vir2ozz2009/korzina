import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import { readFavoriteProgram, writeFavoriteProgram } from "./program";

beforeAll(setupPlatform);

it("bounds configuration audit history without losing the last draft or resetting its revision", async () => {
  await runInDurableObject(catalogStub(), (_instance, { storage }) => {
    for (let expectedRevision = 0; expectedRevision < 103; expectedRevision++) {
      storage.transactionSync(() =>
        writeFavoriteProgram(storage, { action: "save", expectedRevision, terms: { rateBps: 2000 } }, "owner"),
      );
    }
    expect(
      storage.sql
        .exec(
          "SELECT COUNT(*) AS count,MIN(revision) AS first,MAX(revision) AS last FROM favorite_product_program_events",
        )
        .one(),
    ).toEqual({ count: 100, first: 4, last: 103 });
    expect(readFavoriteProgram(storage)).toMatchObject({ revision: 103, draft: { rateBps: 2000 } });
  });
});
