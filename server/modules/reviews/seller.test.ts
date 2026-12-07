import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { getAuth, sellerFixture } from "../../testing/auth";
import { catalogSql } from "../catalog/testing";
import {
  json,
  own,
  publicPage,
  save,
  seed,
  seller,
  sellerPage,
  sellerPath,
  sellerWrite,
  settings,
  setupReviews,
  write,
} from "./testing";

setupReviews();
it("О-04/05/07: flags × visibility × comment; no private fields or hidden payloads", async () => {
  const visible = await seed("visible", 5, "<script>private contact</script>", 2, 0, "Ответ"),
    hidden = await seed("hidden", 3, "secret", 3, 1, "hidden reply");
  await seed("empty", 4, "", 4);
  for (const enabled of [0, 1])
    for (const comments of [0, 1]) {
      await catalogSql("UPDATE review_state SET enabled=?,comments=? WHERE id=1", enabled, comments);
      const page = await publicPage();
      expect(page.rating).toEqual(enabled ? { enabled: true, count: 3, average: 4 } : { enabled: false });
      expect(page.items.map((r) => r.id)).toEqual(enabled && comments ? [visible] : []);
      for (const row of page.items)
        expect(Object.keys(row).sort()).toEqual(["id", "stars", "pack", "buyerUpdatedAt", "comment", "reply"].sort());
      expect(JSON.stringify(page)).not.toContain(hidden);
      expect((await sellerPage()).items).toHaveLength(3);
    }
});
it("О-08: products alone suffices, orders alone and revoked rights fail even on replay; shop isolated", async () => {
  const row = await write(),
    staff = await sellerFixture("korzina-demo-lavka", "employee", ["products"]),
    orders = await sellerFixture("korzina-demo-lavka", "employee", ["orders"]);
  // Fixture legacy employees get defaults; explicit staff role makes rights exact.
  for (const actor of [staff, orders])
    await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE account_id=?")
      .bind(actor.accountId)
      .run();
  expect((await getAuth(sellerPath, orders.headers)).status).toBe(403);
  expect((await getAuth(sellerPath, staff.headers)).status).toBe(200);
  const input = { action: "visibility", id: row.id, hidden: true, expectedVersion: row.version },
    requestKey = `r143.${Date.now()}.${crypto.randomUUID()}`;
  await json(await sellerWrite(input, staff.headers, requestKey));
  await env.PLATFORM.prepare("UPDATE memberships SET permissions='[]' WHERE account_id=?").bind(staff.accountId).run();
  expect((await sellerWrite(input, staff.headers, requestKey)).status).toBe(403);
  expect((await getAuth(sellerPath, staff.headers)).status).toBe(403);
  expect((await getAuth("/api/seller/reviews?store=test2", seller.headers)).status).toBe(403);
});
it("О-09/15: reply tied to exact text; stars preserve reply, text clears it and old versions cannot resurrect", async () => {
  let row = await write();
  await json(await sellerWrite({ action: "reply", id: row.id, reply: "Спасибо", expectedVersion: row.version }));
  row = (await own()).items[0];
  row = await write({ stars: 3, expectedVersion: row.version });
  expect(row.reply).toBe("Спасибо");
  await json(await sellerWrite({ action: "visibility", id: row.id, hidden: true, expectedVersion: row.version }));
  row = (await own()).items[0];
  const stale = row.version;
  row = await write({ comment: "Новый текст", expectedVersion: row.version });
  expect(row.reply).toBeNull();
  expect(row.hidden).toBe(true);
  expect(
    (await sellerWrite({ action: "reply", id: row.id, reply: "Поздний ответ", expectedVersion: stale })).status,
  ).toBe(409);
  expect((await publicPage()).items).toEqual([]);
  await json(await sellerWrite({ action: "visibility", id: row.id, hidden: false, expectedVersion: row.version }));
  expect((await publicPage()).items[0].comment).toBe("Новый текст");
});
it("О-05/13/15: settings version conflict, disabling does not erase flags; reply boundaries and empty comment", async () => {
  let row = await write();
  for (const reply of ["", " ", "😀".repeat(1001)])
    expect((await sellerWrite({ action: "reply", id: row.id, reply, expectedVersion: row.version })).status).toBe(400);
  await json(
    await sellerWrite({ action: "reply", id: row.id, reply: "😀".repeat(1000), expectedVersion: row.version }),
  );
  row = (await own()).items[0];
  await json(await sellerWrite({ action: "settings", enabled: false, comments: false, expectedVersion: 0 }));
  expect((await sellerWrite({ action: "settings", enabled: true, comments: true, expectedVersion: 0 })).status).toBe(
    409,
  );
  expect(await settings()).toMatchObject({ enabled: false, comments: false, version: 1 });
  expect((await save({ expectedVersion: row.version })).status).toBe(409);
  await json(await sellerWrite({ action: "settings", enabled: true, comments: false, expectedVersion: 1 }));
  expect((await own()).items[0].reply).toBe("😀".repeat(1000));
  expect((await publicPage()).items).toEqual([]);
  row = await write({ comment: "", expectedVersion: row.version });
  expect(
    (await sellerWrite({ action: "reply", id: row.id, reply: "Нет текста", expectedVersion: row.version })).status,
  ).toBe(409);
});
it("О-16: keyset public pages, same first two; seller product/name/visibility filters compose", async () => {
  for (let i = 0; i < 25; i++) await seed(`p:${i}`, 5, `Текст ${i}`, i + 100);
  await seed("new-hidden", 5, "Не показывать", 1000, 1);
  await seed("new-empty", 5, "", 2000);
  const first = await publicPage(),
    inline = await publicPage("&limit=2");
  expect(first.items).toHaveLength(20);
  expect(inline.items).toEqual(first.items.slice(0, 2));
  await seed("newer", 5, "Новее", 3000);
  const second = await publicPage(`&cursor=${encodeURIComponent(first.nextCursor ?? "")}`);
  expect(second.items).toHaveLength(5);
  expect(second.items.some((r) => first.items.some((x) => x.id === r.id))).toBe(false);
  const filtered = await sellerPage("&product=product-01&search=" + encodeURIComponent("ТОМАТЫ") + "&filter=hidden");
  expect(filtered.items).toHaveLength(1);
  expect((await sellerPage("&search=" + encodeURIComponent("Не показывать"))).items).toEqual([]);
});
