import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { emptyBroadcast, prepareBroadcast } from "../../../../shared/broadcast-drafts";
import type { CashbackProgram } from "../../../../shared/contracts/cashback";
import type { FavoriteProductTerms, SellerFavoriteProgram } from "../../../../shared/contracts/favorite-product";
import { HttpError } from "../../../../shared/http-error";
import { fromBasisPoints, minorInput, parseMinorInput, toBasisPoints } from "../../../../shared/money";
import { useCatalogNav } from "../catalog/navigation";
import type { ProgramKey } from "./mechanics";
import { type FriendsPage, programRequest, type RegularPage, useProgramRead } from "./r7-data";
import { programView, switchInput } from "./r7-program";
import { useR7Command } from "./useR7Command";
export type ProgramProps = { id: ProgramKey; store: string; account: string; zone: string; publish: boolean };
export function useR7Program({ id, store, account, zone, publish }: ProgramProps) {
  const nav = useCatalogNav(store),
    q = useProgramRead(store, account, id),
    command = useR7Command(store, account);
  const [sheet, setSheet] = useState(""),
    [rate, setRate] = useState(""),
    [reward, setReward] = useState(""),
    [custom, setCustom] = useState(false),
    [full, setFull] = useState(false),
    [example, setExample] = useState(false),
    [more, setMore] = useState(false),
    [saved, setSaved] = useState(false),
    [secondStage, setSecondStage] = useState<unknown>();
  const data = q.data,
    currency = data && "currency" in data ? data.currency : "RUB",
    view = programView(id, data, currency);
  const denied = command.denied || (q.error instanceof HttpError && [401, 403].includes(q.error.status));
  const pCash = data as CashbackProgram,
    pFavorite = data as SellerFavoriteProgram,
    pFriend = data as FriendsPage,
    pRegular = data as RegularPage;
  const orders = useQuery({
    queryKey: ["seller-regular-orders", store, account],
    enabled: id === "regular" && !!view && pRegular.program.version > 0,
    retry: false,
    queryFn: () =>
      programRequest<{ active: number; orders: unknown[] }>(store, "regular", undefined, undefined, "/orders"),
  });
  const close = () => {
    if (command.busy || command.uncertain) return;
    setSheet("");
  };
  function edit() {
    if (!view) return;
    setRate(
      id === "friends"
        ? pFriend.program.terms
          ? minorInput(pFriend.program.terms.discountMinor, currency)
          : currency === "RUB"
            ? "300"
            : ""
        : String(
            fromBasisPoints(
              id === "cashback"
                ? (pCash.draft?.rateBps ?? view.rate)
                : id === "favorite"
                  ? (pFavorite.draft?.rateBps ?? view.rate)
                  : view.rate,
            ),
          ),
    );
    setReward(
      id === "friends"
        ? pFriend.program.terms
          ? minorInput(pFriend.program.terms.rewardMinor, currency)
          : currency === "RUB"
            ? "300"
            : ""
        : "",
    );
    setSheet("edit");
    setCustom(false);
    setSaved(false);
  }
  const numeric =
    id === "friends"
      ? parseMinorInput(rate, currency)
      : /^\d+(?:[.,]\d{1,2})?$/u.test(rate)
        ? toBasisPoints(rate)
        : undefined;
  const rewardMinor = parseMinorInput(reward, currency);
  const valid =
    numeric !== undefined &&
    numeric > 0 &&
    numeric <= (id === "friends" ? 1000000000 : 10000) &&
    (id !== "regular" || numeric >= 100) &&
    (id !== "friends" || (rewardMinor !== undefined && rewardMinor > 0 && rewardMinor <= 1000000000));
  const cashTerms = {
    ...(pCash?.draft ?? pCash?.published ?? { rateBps: 300, limitBps: 3000 }),
    rateBps: numeric ?? view?.rate ?? 300,
  };
  const favoriteTerms: FavoriteProductTerms = {
    assortment: { mode: "all" },
    startMode: "immediate",
    threshold: null,
    durationDays: null,
    changeDays: 7,
    ...pFavorite?.published,
    ...pFavorite?.draft,
    rateBps: numeric ?? view?.rate ?? 1500,
  } as FavoriteProductTerms;
  async function save() {
    if (!view || !valid) return;
    let body: unknown = secondStage;
    if (!body) {
      body =
        id === "cashback"
          ? { action: "publish", expectedRevision: view.version, terms: cashTerms }
          : id === "favorite"
            ? { action: "publish", expectedRevision: view.version, terms: favoriteTerms }
            : id === "regular"
              ? { expectedVersion: view.version, active: true, rateBps: numeric }
              : { action: "save", expectedVersion: view.version, terms: { discountMinor: numeric, rewardMinor } };
    }
    const ok = await command.run({ path: "", program: id, body });
    if (ok && id === "friends" && !view.on && view.configured && !secondStage) {
      const latest = await q.refetch();
      const next = latest.data as FriendsPage | undefined;
      if (next) {
        const resume = { action: "resume", expectedVersion: next.program.version };
        setSecondStage(resume);
        const complete = await command.run({ path: "", program: id, body: resume });
        if (!complete) return;
      }
    }
    if (ok) {
      setSecondStage(undefined);
      setSaved(true);
      setSheet("");
    }
  }
  async function toggle(on: boolean) {
    if (!view || !data) return;
    const ok = await command.run({ path: "", program: id, body: switchInput(id, view, data, on) });
    if (ok) {
      setSheet("");
      setSaved(on);
    }
  }
  const backFull = () => {
    setFull(false);
    void q.refetch();
  };
  const canWrite = !!view && !((id === "regular" && !pRegular.telegram) || (id === "friends" && !pFriend.telegram));
  function broadcast() {
    if (!view) return;
    prepareBroadcast(`${store}:${account}`, {
      ...emptyBroadcast(),
      title:
        id === "cashback"
          ? `${fromBasisPoints(view.rate)}% кэшбэком`
          : id === "friends"
            ? view.label
            : `Скидка ${fromBasisPoints(view.rate)}%`,
      text: view.sentence,
    });
    nav.open("/seller/promotions/broadcasts", { back: nav.location.href });
  }
  return {
    id,
    store,
    account,
    zone,
    publish,
    nav,
    q,
    command,
    sheet,
    setSheet,
    rate,
    setRate,
    reward,
    setReward,
    custom,
    setCustom,
    full,
    setFull,
    example,
    setExample,
    more,
    setMore,
    saved,
    secondStage,
    data,
    currency,
    view,
    denied,
    pCash,
    pFavorite,
    pFriend,
    pRegular,
    orders,
    close,
    edit,
    numeric,
    rewardMinor,
    valid,
    cashTerms,
    favoriteTerms,
    save,
    toggle,
    backFull,
    canWrite,
    broadcast,
  };
}
export type R7ProgramState = ReturnType<typeof useR7Program>;
