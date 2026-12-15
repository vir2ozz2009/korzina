import { useCallback, useEffect, useState } from "react";
import type { Permission } from "../../../../shared/contracts/auth";
import type { PromoOffer, PromoTerms } from "../../../../shared/contracts/promo";
import { HttpError } from "../../../../shared/http-error";
import { useRegularSeller } from "../../../regular-orders";
import { useCatalogNav } from "../catalog/navigation";
import { candidates, classify, enabledOffer, groups, type Key, mechanics, type ProgramKey, preset } from "./mechanics";
import { offerSubtitle } from "./offer-subtitle";
import { programPaths, useProgramRead, usePromotionRegistry } from "./r7-data";
import { programView, switchInput } from "./r7-program";
import { useR7Command } from "./useR7Command";

type Selection = { tab?: string; goal: number | null; list: Key | "drafts" | "history" | null; filter: string };
let lastScope = "";
const selections = new Map<string, Selection>();
export function useR7Home({
  store,
  account,
  permissions,
  allowed,
  create,
  price,
  personal,
}: {
  store: string;
  account: string;
  permissions: Permission[];
  allowed: boolean;
  create: (kind: PromoTerms["kind"], preset?: Partial<PromoTerms>) => void;
  price: () => void;
  personal: () => void;
}) {
  const nav = useCatalogNav(store),
    scope = `${store}:${account}`;
  const [selection, setSelection] = useState<Selection>(() => {
    if (lastScope !== scope) selections.clear();
    lastScope = scope;
    return selections.get(scope) ?? { goal: null, list: null, filter: "active" };
  });
  const patch = useCallback((v: Partial<Selection>) => setSelection((p) => ({ ...p, ...v })), []);
  useEffect(() => {
    selections.set(scope, selection);
  }, [scope, selection]);
  const registry = usePromotionRegistry(store, account);
  const cashback = useProgramRead(store, account, "cashback", allowed),
    favorite = useProgramRead(store, account, "favorite", allowed),
    regular = useRegularSeller(store, account, allowed),
    friends = useProgramRead(store, account, "friends", allowed);
  const queries = { cashback, favorite, regular, friends };
  const command = useR7Command(store, account);
  const [confirm, setConfirm] = useState<{ id: Key; offer?: PromoOffer }>(),
    [undo, setUndo] = useState<{ id: Key; offer?: PromoOffer }>();
  const currency = registry.data?.currency ?? "RUB",
    offers = registry.data?.offers ?? [],
    prices = registry.data?.prices ?? [];
  const personalOffers = offers.filter((o) => o.personalListing),
    activePersonal = personalOffers.filter((o) => o.personalListing?.status === "active");
  const priceCount = new Set(prices.map((p) => p.productId)).size;
  function view(id: Key) {
    return id in queries ? programView(id as ProgramKey, queries[id as ProgramKey].data, currency) : undefined;
  }
  function reason(id: Key) {
    if (!allowed && id in queries) return "Управляют владелец и управляющий";
    if (id in queries) {
      const q = queries[id as ProgramKey];
      if (q.error instanceof HttpError && q.error.status === 403)
        return q.error.code === "FEATURE_DISABLED"
          ? `${mechanics[id].name} не подключён для магазина`
          : "Управляют владелец и управляющий";
    }
    if (
      (id === "regular" && regular.data && !regular.data.telegram) ||
      (id === "friends" && friends.data && !friends.data.telegram)
    )
      return "Подключите Telegram магазина";
  }
  const loading = registry.isPending || (allowed && Object.values(queries).some((q) => q.isPending));
  const incomplete =
    registry.isError ||
    (allowed &&
      Object.values(queries).some((q) => q.isError && !(q.error instanceof HttpError && q.error.status === 403)));
  const running = (id: Key) =>
    id in queries
      ? !!view(id)?.on
      : id === "personal"
        ? activePersonal.length > 0
        : id === "price"
          ? prices.some((p) => p.status === "active")
          : offers.some((o) => !o.personalListing && classify(o.terms) === id && o.status === "active");
  const enabled = (id: Key) =>
    id in queries
      ? !!view(id)?.on
      : id === "personal"
        ? activePersonal.length > 0
        : id === "price"
          ? prices.length > 0
          : offers.some((o) => !o.personalListing && classify(o.terms) === id && enabledOffer(o));
  const total =
    Object.keys(queries).filter((k) => view(k as Key)?.on).length +
    offers.filter((o) => !o.personalListing && enabledOffer(o)).length +
    (activePersonal.length ? 1 : 0) +
    (priceCount ? 1 : 0);
  const tab = selection.tab ?? (total ? "on" : "goals");
  useEffect(() => {
    if (!loading && !incomplete && !selection.tab) patch({ tab: total ? "on" : "goals" });
  }, [loading, incomplete, selection.tab, total, patch]);
  async function toggle(id: Key, offer?: PromoOffer, on = false) {
    if (command.busy) return;
    if (!on) {
      setConfirm({ id, offer });
      return;
    }
    let ok = false;
    if (offer) ok = await command.run({ path: `/${offer.id}`, body: { action: "enable", revision: offer.revision } });
    else if (id in queries) {
      const v = view(id),
        data = queries[id as ProgramKey].data;
      if (v && data)
        ok = await command.run({
          path: "",
          program: id as ProgramKey,
          body: switchInput(id as ProgramKey, v, data, true),
        });
    }
    if (ok) setUndo({ id, offer });
  }
  async function disable(target: { id: Key; offer?: PromoOffer }) {
    const { id, offer } = target;
    if (offer) {
      const fresh = offers.find((o) => o.id === offer.id) ?? offer;
      await command.run({ path: `/${offer.id}`, body: { action: "disable", revision: fresh.revision } });
    } else {
      const v = view(id),
        data = queries[id as ProgramKey].data;
      if (v && data)
        await command.run({ path: "", program: id as ProgramKey, body: switchInput(id as ProgramKey, v, data, false) });
    }
    setConfirm(undefined);
    setUndo(undefined);
  }
  function openOffer(o: PromoOffer) {
    nav.open(`/seller/promotions/${o.id}`, { back: nav.location.href });
  }
  function open(id: Key, forceCreate = false) {
    if (reason(id)) return;
    if (id in queries) {
      nav.open(`/seller/${programPaths[id as ProgramKey]}`, { back: nav.location.href });
      return;
    }
    if (id === "personal") {
      if (!activePersonal.length || forceCreate) personal();
      else nav.openCustomer("/seller/personal-offers");
      return;
    }
    if (id === "price") {
      if (!priceCount || forceCreate) price();
      else patch({ list: id, filter: "active" });
      return;
    }
    const rows = candidates(offers, id);
    if (!forceCreate && rows.length === 1) {
      openOffer(rows[0]);
      return;
    }
    if (!forceCreate && rows.length > 1) {
      patch({ list: id, filter: "active" });
      return;
    }
    if (id === "next") {
      create("automatic", preset(id, currency));
      return;
    }
    create(["code", "newcode"].includes(id) ? "code" : "automatic", preset(id, currency));
  }
  const subtitle = (o: PromoOffer, compact = false) => offerSubtitle(o, currency, compact);
  const listRows = offers
    .filter((o) =>
      selection.list === "drafts"
        ? o.status === "draft"
        : selection.list === "history"
          ? o.personalListing
            ? o.personalListing.status !== "active"
            : ["disabled", "ended"].includes(o.status)
          : !o.personalListing && classify(o.terms) === selection.list,
    )
    .filter((o) =>
      selection.filter === "active"
        ? enabledOffer(o)
        : selection.filter === "history"
          ? ["ended", "disabled"].includes(o.status)
          : selection.filter === "all" || o.status === selection.filter,
    );
  const title = selection.list
    ? selection.list === "drafts"
      ? "Черновики"
      : selection.list === "history"
        ? "История"
        : mechanics[selection.list].name
    : selection.goal !== null
      ? groups[selection.goal].name
      : "Акции";

  return {
    nav,
    store,
    account,
    permissions,
    selection,
    patch,
    registry,
    queries,
    command,
    confirm,
    setConfirm,
    undo,
    setUndo,
    currency,
    offers,
    prices,
    activePersonal,
    priceCount,
    view,
    reason,
    loading,
    incomplete,
    running,
    enabled,
    total,
    tab,
    toggle,
    disable,
    openOffer,
    open,
    subtitle,
    listRows,
    title,
  };
}
export type R7HomeState = ReturnType<typeof useR7Home>;
