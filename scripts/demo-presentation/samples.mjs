// Synthetic guests have reserved fictional phone numbers and no Telegram channel.
// All orders and reviews go through the real application lifecycle; no SQL writes.
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};

export async function requireQuietShop(api) {
  const notifications = await api("/api/seller/team/notifications");
  assert(
    notifications.recipients.every((r) => r.names.length === 0),
    "Order notifications have real recipients; no orders may be placed until delivery is safely disabled",
  );
  const broadcasts = await api("/api/seller/broadcasts");
  assert(
    !broadcasts.active && !broadcasts.rows.some((r) => ["scheduled", "sending", "pending"].includes(r.status)),
    "Pending broadcasts must be stopped through the normal seller controls",
  );
}

export async function applyPromotions(_content, journal, api) {
  const command = (key, path, body) => journal.command(key, path, body, api);
  const ids = journal.data.ids;
  const product = async (key) => api(`/api/seller/catalog/products/${ids[`products:${key}`]}`);
  const croissant = (await product("croissant")).variants[0];
  const coffee = (await product("coffee")).variants[0];
  const terms = [
    {
      key: "demo15",
      name: "Скидка по коду",
      kind: "code",
      code: "DEMO15",
      discount: { type: "percent", value: 1500 },
      scope: { type: "all" },
      confirmed: false,
      publicInCart: true,
    },
    {
      key: "breakfast",
      name: "Кофе и круассан",
      kind: "automatic",
      discount: { type: "fixed", value: 0 },
      group: {
        type: "bundle",
        components: [
          { variantId: coffee.id, quantity: 1 },
          { variantId: croissant.id, quantity: 1 },
        ],
        priceMinor: Math.round((coffee.priceMinor + croissant.priceMinor) * 0.9),
        limit: 1,
      },
      scope: { type: "variants", ids: [coffee.id, croissant.id] },
      confirmed: false,
      publicInCart: true,
    },
  ];
  for (const { key, ...t } of terms) {
    const label = `promo:${key}`;
    if (!ids[label]) {
      const saved = await command(label, "/api/seller/promotions", { action: "publish", revision: 0, terms: t });
      ids[label] = saved.id;
      await journal.save();
    }
  }
  const program = await api("/api/seller/cashback");
  if (!journal.data.commands["cashback:5"]?.done)
    await command("cashback:5", "/api/seller/cashback", {
      action: "publish",
      expectedRevision: program.revision,
      terms: { rateBps: 500, limitBps: 2000 },
    });
  // Ordinary product discounts use the existing variant price mechanism.
  for (const key of ["tomato", "milk", "blueberry"]) {
    const label = `price:${key}`;
    if (journal.data.commands[label]?.done) continue;
    const p = await product(key);
    const body = {
      expectedRevision: p.revision,
      name: p.name,
      description: p.description,
      ingredients: p.ingredients,
      storageNotes: p.storageNotes,
      categoryId: p.categoryId,
      brandId: p.brandId,
      status: p.status,
      recommendations: p.recommendations,
      recommendationIds: p.recommendationIds,
      photos: p.photos.map((photo) => ({ id: photo.id })),
      variants: p.variants.map((v) => ({
        id: v.id,
        name: v.name,
        priceMinor: Math.round(v.priceMinor * 0.9),
        oldPriceMinor: v.priceMinor,
        visible: v.visible,
        stock: v.stock,
        stockBaseline: { stock: v.stock, revision: v.stockRevision, purchased: v.purchased },
      })),
    };
    await command(label, `/api/seller/catalog/products/${p.id}`, body);
  }
}

export async function applySamples(content, journal, seller, guestApi) {
  await requireQuietShop(seller);
  const sellerCommand = (key, path, body) => journal.command(key, path, body, seller);
  const prefs = await seller("/api/seller/reviews/settings");
  if (!prefs.enabled || !prefs.comments)
    await sellerCommand("review-settings", "/api/seller/reviews", {
      action: "settings",
      enabled: true,
      comments: true,
      expectedVersion: prefs.version,
    });
  const groups = Map.groupBy(content.reviews, (r) => r.syntheticCustomerKey);
  let buyerIndex = 0;
  for (const [customerKey, drafts] of groups) {
    buyerIndex++;
    const prefix = `buyer:${customerKey}`;
    const ids = journal.data.ids;
    const session = await journal.command(`${prefix}:session`, "/api/auth/guest", { bearer: true }, guestApi());
    const buyer = guestApi(session.token);
    const command = (key, path, body) => journal.command(`${prefix}:${key}`, path, body, buyer);
    // NANP 202-555-0100..0199 is reserved for fictional use, never called or messaged.
    const phone = `+1202555010${buyerIndex}`;
    if (!journal.data.commands[`${prefix}:contact`]?.done)
      await command("contact", "/api/auth/contact", { phone, confirmed: true });
    if (!journal.data.commands[`${prefix}:profile`]?.done) {
      const profile = await buyer("/api/profile");
      await command("profile", "/api/profile", { revision: profile.revision, name: drafts[0].author, phone });
    }
    const orderKey = `${prefix}:order`;
    const lines = [];
    for (const draft of drafts) {
      const productId = ids[`products:${draft.product}`];
      const product = await seller(`/api/seller/catalog/products/${productId}`);
      lines.push({ productId, variantId: product.variants[0].id, stock: product.variants[0].stock });
    }
    if (!journal.data.commands[orderKey]?.done) {
      if (!journal.data.commands[`${prefix}:cart`]?.done) {
        const cart = await buyer("/api/cart");
        assert(cart.lines.length === 0, "Synthetic cart has unexpected lines");
        await command("cart", "/api/cart", {
          addItems: lines.map((l) => ({ variantId: l.variantId, quantity: 1 })),
          expectedRevision: cart.revision,
        });
      }
      if (!journal.data.commands[`${prefix}:receiving`]?.done) {
        const receiving = await buyer("/api/receiving");
        await command("receiving", "/api/receiving", {
          receiving: { mode: "pickup" },
          expectedRevision: receiving.revision,
          complete: true,
        });
      }
      // Reuse a pending checkout's exact quote after an ambiguous response.
      const pending = journal.data.commands[orderKey];
      const quote = pending?.request ?? (await buyer("/api/quote", {}, `dp.quote.${customerKey}`));
      if (!pending) {
        assert(
          quote.currency === "VND" && quote.paymentSettings.methods.includes("cash") && !quote.telegramLinked,
          "Synthetic checkout must use VND, cash and no Telegram",
        );
        assert(quote.totalMinor === quote.itemsMinor + quote.deliveryMinor, "Quote total mismatch");
        journal.data.stockBefore ??= {};
        journal.data.stockBefore[customerKey] = lines;
        await journal.save();
      }
      await requireQuietShop(seller);
      const body = pending?.request ?? { quoteRevision: quote.quoteRevision, payment: "cash" };
      const order = await command("order", "/api/checkout", body);
      assert(order.lines.length === drafts.length && order.totalMinor > 0, "Order composition/total mismatch");
    }
    const order = journal.data.commands[orderKey].result;
    ids[orderKey] = order.number;
    await journal.save();
    const route = `/api/seller/orders/${order.number}`;
    for (const [action, extra] of [
      ["accept", {}],
      ["markReady", { confirmIncomplete: true }],
      ["markPickedUp", { payment: { method: "debt" } }],
    ]) {
      const label = `${prefix}:${action}`;
      if (journal.data.commands[label]?.done) continue;
      const current = await seller(route);
      await sellerCommand(label, `${route}/transition`, { action, expectedRevision: current.revision, ...extra });
    }
    const eligible = await buyer(`/api/reviews?order=${order.number}`);
    assert(eligible.eligible, "Order not received; reviews forbidden");
    for (const draft of drafts) {
      const line = order.lines.find((l) => l.productId === ids[`products:${draft.product}`]);
      assert(line && line.quantity === 1, "Missing received review line");
      const key = `review:${draft.product}`;
      let result = journal.data.commands[`${prefix}:${key}`]?.result;
      if (!result)
        result = await command(key, "/api/reviews", {
          action: "save",
          order: order.number,
          line: line.lineId ?? line.variantId,
          stars: draft.rating,
          comment: draft.comment,
          expectedVersion: null,
        });
      if (draft.reply) {
        const reviewId = result.outcome.id;
        const review = await seller(`/api/seller/reviews/${reviewId}`);
        const label = `${prefix}:reply:${draft.product}`;
        if (!journal.data.commands[label]?.done)
          await sellerCommand(label, "/api/seller/reviews", {
            action: "reply",
            id: reviewId,
            reply: draft.reply,
            expectedVersion: review.version,
          });
      }
    }
    const sellerOrder = await seller(route);
    assert(
      sellerOrder.stage === "completed" && sellerOrder.totalMinor === order.totalMinor,
      "Seller received order/total mismatch",
    );
    const received = await buyer(`/api/checkout/orders/${order.number}`);
    assert(received.totalMinor === order.totalMinor, "Buyer order total changed");
  }
  for (const product of new Set(content.reviews.map((r) => r.product))) {
    const id = journal.data.ids[`products:${product}`];
    const publicReviews = await seller(`/api/reviews/public/${id}?limit=50`);
    assert(
      publicReviews.rating.enabled && publicReviews.rating.count >= 3 && publicReviews.items.length >= 3,
      `Public rating missing: ${product}`,
    );
  }
  return {
    syntheticOrders: groups.size,
    reviews: content.reviews.length,
    ratedProducts: 12,
    replies: content.reviews.filter((r) => r.reply).length,
  };
}
