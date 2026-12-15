import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { Screen } from "../../../../app/shell/Screen";
import { sellerHistory } from "../../../../app/shell/tab-history";
import type { PromoOffer, PromoTerms } from "../../../../shared/contracts/promo";
import { HttpError } from "../../../../shared/http-error";
import { useShowcaseGeneration } from "../../../../shared/showcase-banner";
import { Card } from "../../../../ui/Card";
import { Header } from "../../../../ui/Header";
import { useCatalogNav } from "../catalog/navigation";
import { type PromoCatalog, promoRequest } from "./api";
import { PromoExample } from "./PromoExample";
import { type Action, type Panel, PromoPanel } from "./PromoPanel";
import { PromoPicker } from "./PromoPicker";
import { usePromoPersonalFlow } from "./promo-personal-flow";
import { R7Home } from "./R7Home";
import { R7OfferDetail } from "./R7OfferDetail";
import { promoAttempt, storeR7Attempt } from "./r7-attempt";
import { usePromotionRegistry } from "./r7-data";
import { validatedPromo } from "./validate";
import { WorkspaceFrame, type WorkspaceProps } from "./WorkspaceFrame";
export function PromoWorkspace({ store, account, permissions, zone, cashbackAllowed = false }: WorkspaceProps) {
  const generation = useRef(useShowcaseGeneration()).current;
  const nav = useCatalogNav(store);
  const id = nav.location.pathname.split("/")[3];
  useEffect(() => sellerHistory.visit(nav.location.href), [nav.location.href]);
  const client = useQueryClient();
  const [chooser, setChooser] = useState<Parameters<typeof PromoPicker>[0]["step"]>();
  const [previousChooser, setPreviousChooser] = useState<typeof chooser>();
  const [panel, setPanel] = useState<Panel>();
  const [exampleBack, setExampleBack] = useState<Panel>();
  const [revoked, setRevoked] = useState(false);
  const revoke = useCallback(() => setRevoked(true), []);
  const [terms, setTerms] = useState<PromoTerms>();
  const [error, setError] = useState("");
  const [published, setPublished] = useState<PromoOffer>();
  const base = ["seller-promotions", store, account] as const;
  const registry = usePromotionRegistry(store, account, !id);
  const detail = useQuery({
    queryKey: [...base, "offer", id],
    queryFn: () => promoRequest<PromoOffer & { currency?: string; timeZone?: string }>(store, `/${id}`),
    enabled: !!id,
    retry: false,
  });
  const catalog = useQuery({
    queryKey: [...base, "catalog"],
    queryFn: () => promoRequest<PromoCatalog>(store, "/catalog"),
    enabled: !!(chooser || panel || id),
    retry: false,
  });
  const current = id ? detail.data : undefined;
  const editOpened = useRef(false);
  useEffect(() => {
    if (!editOpened.current && current?.status === "draft" && nav.params.get("edit") === "1") {
      editOpened.current = true;
      setTerms(current.terms);
      setPanel("form");
    }
  }, [current, nav.params]);
  const currency = current?.currency ?? registry.data?.currency ?? "RUB";
  const storeZone = current?.timeZone ?? registry.data?.timeZone ?? zone;
  const personalFlow = usePromoPersonalFlow(store, account, storeZone);
  const openProduct = (id: string, variant?: string) =>
    nav.open(`/seller/products/${id}`, { back: nav.location.href, variant });
  const openList = () => (nav.params.get("back") ? nav.leave("/seller/promotions") : nav.open("/seller/promotions"));
  const close = () => {
    setPanel(undefined);
    setTerms(undefined);
    setError("");
  };
  const mutation = useMutation({
    mutationFn: ({ path, key, body }: { path: string; key: string; body: unknown }) =>
      promoRequest<PromoOffer>(store, path, {}, { body, key, generation }),
    networkMode: "always",
    onSuccess: async (offer, { body }) => {
      client.setQueryData([...base, "offer", offer.id], { ...offer, currency });
      await client.invalidateQueries({ queryKey: [...base, "list"] });
      storeR7Attempt(`${store}:${account}`);
      close();
      if (!id && (body as { action: string }).action === "publish") setPublished(offer);
      else if (id !== offer.id) nav.open(`/seller/promotions/${offer.id}`);
      if (typeof body === "object" && body && "action" in body && body.action === "repeat") {
        setTerms(offer.terms);
        setPanel("form");
      }
    },
    onError: (failure) => {
      if (failure instanceof HttpError && failure.status < 500) storeR7Attempt(`${store}:${account}`);
      if (failure instanceof HttpError && failure.code === "VERSION_CONFLICT" && failure.details) {
        client.setQueryData([...base, "offer", id], failure.details);
        setPanel("summary");
      }
      setError(failure instanceof TypeError ? "Нет связи. Повторите." : failure.message);
    },
  });
  function save(action: Action) {
    if (mutation.isPending) return;
    const body = {
      action,
      revision: current?.revision ?? 0,
      ...((action === "draft" || action === "publish") && {
        terms: terms?.kind === "automatic" && !terms.delivery ? { ...terms, publicInCart: true } : terms,
      }),
    };
    setError("");
    mutation.mutate(promoAttempt(`${store}:${account}`, id ? `/${id}` : "", body));
  }
  function begin(kind: PromoTerms["kind"], preset?: Partial<PromoTerms>) {
    setTerms({
      kind,
      name: "",
      discount: { type: "percent", value: 0 },
      scope: { type: "all" },
      confirmed: false,
      ...(kind === "code" && { personalLimit: 1 }),
      ...preset,
    });
    setError("");
    setPreviousChooser(chooser);
    setChooser(undefined);
    setPanel("form");
  }
  function start(kind: PromoTerms["kind"], preset?: Partial<PromoTerms>) {
    if (kind === "automatic" && preset?.delivery) {
      void promoRequest<{ offer: PromoOffer | null }>(store, "/delivery-policy")
        .then(({ offer }) => {
          if (offer) {
            setChooser(undefined);
            const target = nav.params.get("back");
            const back =
              nav.params.get("delivery") && target && /^\/seller\/receiving(?:\?|$)/u.test(target)
                ? target
                : nav.location.href;
            nav.open(`/seller/promotions/${offer.id}`, { back });
          } else begin(kind, preset);
        })
        .catch((failure) => setError(failure.message));
    } else begin(kind, preset);
  }
  const deliveryOpened = useRef(false);
  useEffect(() => {
    if (nav.params.get("delivery") && !deliveryOpened.current) {
      deliveryOpened.current = true;
      start("automatic", { delivery: true, name: "Бесплатная доставка от суммы", minimumMinor: 1 });
    }
  });
  function review(next: "summary" | "example", candidate = terms) {
    const parsed = validatedPromo(candidate);
    if (!parsed) {
      setError("Проверьте название, код, скидку, товары и срок.");
      setPanel("form");
      return;
    }
    if (next === "example") setExampleBack(panel);
    setTerms(parsed);
    setError("");
    setPanel(next);
  }
  if (
    revoked ||
    [registry.error, detail.error, catalog.error, mutation.error].some(
      (failure) => failure instanceof HttpError && [401, 403].includes(failure.status),
    )
  )
    return (
      <Screen template="list" header={<Header title="Акции" onBack={openList} />}>
        <Card>Акции недоступны для этого магазина или вашей роли.</Card>
      </Screen>
    );
  if (panel === "example" && terms)
    return (
      <PromoExample
        terms={terms}
        catalog={catalog.data}
        store={store}
        back={() => setPanel(exampleBack)}
        revoke={revoke}
      />
    );
  return (
    <WorkspaceFrame
      detail={!!id}
      template="list"
      header={<Header title={current?.terms.name || "Акции"} onBack={id ? openList : undefined} />}
      state={{ query: (id ? detail : registry) as typeof registry }}
    >
      {!id && (
        <R7Home
          {...{ store, account, permissions, published }}
          allowed={cashbackAllowed}
          create={start}
          price={() => setChooser("price")}
          personal={personalFlow.open}
        />
      )}
      {current && (
        <R7OfferDetail
          current={current}
          currency={currency}
          catalog={catalog.data}
          zone={storeZone}
          {...{ store, account }}
          publish={permissions.includes("publish")}
          busy={mutation.isPending}
          edit={() => {
            setTerms(current.terms);
            setPanel("form");
          }}
          review={() => review("summary", current.terms)}
          example={() => review("example", current.terms)}
          disable={() => setPanel("disable")}
          enable={() => setPanel("enable")}
          repeat={() => save("repeat")}
          error={panel ? undefined : error}
          broadcast={() => nav.open("/seller/promotions/broadcasts", { back: nav.location.href })}
          openOrder={(n) => nav.open(`/seller/orders/${n}`, { back: nav.location.href })}
        />
      )}
      <PromoPicker
        step={chooser}
        setStep={setChooser}
        catalog={catalog.data}
        create={start}
        openProduct={openProduct}
        openCustomers={() => nav.openCustomer("/seller/customers", { source: "winback" })}
        openPersonal={() => {
          setChooser(undefined);
          personalFlow.open();
        }}
      />
      {personalFlow.content}
      <PromoPanel
        {...{ panel, setPanel, terms, setTerms, current, currency, zone: storeZone, save, review, close, error }}
        onBackForm={
          previousChooser && !current
            ? () => {
                close();
                setChooser(previousChooser);
              }
            : undefined
        }
        catalog={catalog.data}
        busy={mutation.isPending}
        uncertain={!!mutation.error && (!(mutation.error instanceof HttpError) || mutation.error.status >= 500)}
      />
    </WorkspaceFrame>
  );
}
