import type { ExampleInput, SellerCommand } from "../src/features/favorite-product/seller-api";
import type { CashbackSelection } from "../src/shared/contracts/cashback";
import type {
  FavoriteChoiceInput,
  FavoriteProductTerms,
  SellerFavoriteProgram,
} from "../src/shared/contracts/favorite-product";
import {
  currency,
  defaultLines,
  defaults,
  midnight,
  now,
  products,
  sampleCart,
  zone,
} from "./favorite-product-data.ts";
import { fixtureStore } from "./favorite-product-store.ts";
export function favoriteFixture(scene = "first") {
  let selected = scene === "active" || scene === "spend" ? "granola" : null,
    published = scene !== "off",
    linked = true;
  let selection: CashbackSelection | undefined =
    scene === "spend" ? { mode: "spend", amountMinor: 20000, withoutDiscounts: false } : undefined;
  let program: SellerFavoriteProgram = {
    defaults,
    currency,
    timeZone: zone,
    draft: null,
    published: null,
    publishedRevision: null,
    status: "draft",
    revision: 0,
  };
  const ledger = new Map<string, unknown>(),
    calls: { path: string; key: string; body: unknown }[] = [];
  const assignment = (id: string, t: FavoriteProductTerms = defaults) => ({
    productId: id,
    confirmedAt: now,
    startAt: t.startMode === "next-day" ? midnight : now,
    endAt: null,
    nextChangeAt: midnight,
    timeZone: zone,
    programRevision: 1,
    terms: { startMode: t.startMode, durationDays: t.durationDays, changeDays: t.changeDays },
  });
  function status() {
    const p = products.find((p) => p.productId === selected);
    return {
      program: published ? defaults : null,
      programRevision: 1,
      choiceRevision: p ? 1 : 0,
      hasSelection: !!p,
      current: p
        ? {
            ...assignment(p.productId),
            image: p.image,
            name: p.name,
            unavailable: false,
            effectiveEndAt: null,
            variantId: p.variants[0].id,
            soldOut: false,
          }
        : null,
      future: null,
      activeProductId: selected,
      nextChangeAt: null,
      changeAllowedAt: p ? midnight : null,
      timeZone: zone,
      currency,
      participation: null,
      canChoose: !p,
      canChange: false,
      canRenew: false,
      reason: p ? "change-too-early" : null,
    };
  }
  function route(url: URL, body: unknown, key = ""): unknown {
    const path = url.pathname;
    calls.push({ path, key, body });
    const seller = "/api/seller/favorite-product",
      buyer = "/api/favorite-product";
    if (path === `${buyer}/terms`)
      return { program: published ? defaults : null, programRevision: published ? 1 : null, currency, timeZone: zone };
    if (path === `${buyer}/prices`)
      return {
        currency,
        product: products.find((p) => p.productId === selected) ?? null,
        favoriteProduct: sampleCart(selected).favoriteProduct,
        timeZone: zone,
        futureStartAt: null,
        currentUnavailable: false,
        futureUnavailable: false,
      };
    if (path === `${seller}/products` || path === `${buyer}/products`) {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const list = products.filter((p) => p.name.toLowerCase().includes(q));
      const offset = url.searchParams.has("cursor") ? 3 : 0;
      return { currency, items: list.slice(offset, offset + 3), next: !offset && list.length > 3 ? "next" : null };
    }
    if (path.startsWith(`${buyer}/confirmation/`)) {
      const variantId = path.split("/").at(-1)!;
      const product = products.find((p) => p.variants.some((v) => v.id === variantId))!;
      return {
        product,
        currency,
        program: defaults,
        assignment: assignment(product.productId),
        current: status().current,
        future: null,
        participation: null,
        reason: null,
        canConfirm: true,
        canRenew: false,
        input: {
          variantId,
          productId: product.productId,
          action: "choose",
          programRevision: 1,
          choiceRevision: 0,
          calendarRevision: "calendar",
          priceRevision: `price:${variantId}`,
        },
      };
    }
    if (path === `${seller}/result` || path === `${buyer}/result`)
      return { result: ledger.get((body as { key: string }).key) ?? null };
    if (path === buyer) {
      if (body) {
        if (ledger.has(key)) return ledger.get(key);
        selected = (body as FavoriteChoiceInput).productId;
        ledger.set(key, status());
      }
      return status();
    }
    if (path === seller) {
      if (body) {
        const input = body as SellerCommand;
        if (ledger.has(key)) return ledger.get(key);
        program = { ...program, revision: program.revision + 1 };
        if (input.action === "save") program.draft = input.terms;
        if (input.action === "publish") {
          program.published = input.terms;
          program.status = "active";
          program.publishedRevision = program.revision;
          program.draft = null;
        }
        if (input.action === "disable" || input.action === "enable")
          program.status = input.action === "disable" ? "disabled" : "active";
        ledger.set(key, structuredClone(program));
      }
      return program;
    }
    if (path === `${seller}/example`) {
      const i = body as ExampleInput,
        item = products.find((p) => p.productId === i.productId) ?? null;
      const a = i.selected && i.productId && i.participates ? assignment(i.productId, i.terms) : null;
      const cart = sampleCart(
        !i.cashback?.withoutDiscounts && a && a.startAt === now ? a.productId : null,
        i.lines,
        i.terms.rateBps,
      );
      const quote = cart.cashback!;
      quote.withoutDiscounts = !!i.cashback?.withoutDiscounts;
      quote.availableMinor = i.cashback?.balanceMinor ?? 0;
      quote.maximumMinor = Math.min(quote.availableMinor, quote.eligibleMinor * 0.2);
      quote.spendMinor = i.cashback?.spend
        ? Math.min(i.cashback.amountMinor ?? quote.maximumMinor, quote.maximumMinor)
        : 0;
      quote.requestedMinor = i.cashback?.spend ? quote.spendMinor : null;
      quote.earnMinor = quote.spendMinor ? 0 : quote.earnMinor;
      const deliveryMinor = i.receiving === "pickup" ? 0 : 10000;
      return {
        cart,
        terms: i.terms,
        product: item,
        assignment: a,
        participates: i.participates,
        currency,
        timeZone: zone,
        quote: cart.cashback,
        receiving: i.receiving ?? "delivery",
        canDeliver: true,
        offersEnabled: true,
        canPickup: true,
        deliveryMinor,
        totalMinor: cart.totalMinor + deliveryMinor - quote.spendMinor,
      };
    }
    if (path === "/api/cart" && body && "cashback" in Object(body))
      selection = (body as { cashback: CashbackSelection }).cashback;
    const cart = sampleCart(selected);
    if (selection?.mode === "spend" && cart.cashback) {
      const q = cart.cashback;
      q.spendMinor = Math.min(selection.amountMinor ?? q.maximumMinor, q.maximumMinor);
      q.requestedMinor = selection.amountMinor;
      q.earnMinor = 0;
      cart.totalMinor -= q.spendMinor;
      cart.adjustments.push({ kind: "cashback", sourceId: "cashback", label: "Кэшбэк", amount: -q.spendMinor });
      cart.revision++;
    }
    return fixtureStore(path, cart, linked, () => {
      linked = false;
    });
  }
  return {
    route,
    calls,
    get published() {
      return published;
    },
    get selected() {
      return selected;
    },
    setSelected: (id: string | null) => {
      selected = id;
    },
    setPublished: (v: boolean) => {
      published = v;
    },
    defaultLines,
  };
}
