import type {
  FavoriteAssignment,
  FavoriteAssignmentView,
  FavoriteChoiceInput,
  FavoriteChoiceReason,
  FavoriteConfirmation,
  FavoriteProductStatus,
  FavoriteVariant,
} from "../../../src/shared/contracts/favorite-product";
import { calendarDate, shopDateTime, shopDayStart } from "../../../src/shared/datetime";
import { ApiError } from "../../../src/shared/errors";
import type { ShopEnv } from "../../shop/env";
import { favoriteProductByVariant } from "./assortment";
import { selectionCalendar } from "./calendar";
import { favoriteShopContext } from "./context";
import { assortmentContains } from "./program";
import { persistChoice, projectFavoriteProduct } from "./projection";
import { favoriteParticipation } from "./purchases";

type Env = ShopEnv["Bindings"];
function withoutDisplay(assignment: FavoriteAssignmentView | null): FavoriteAssignment | null {
  if (!assignment) return null;
  const { name: _name, image: _image, unavailable: _unavailable, effectiveEndAt: _end, ...value } = assignment;
  return value;
}

const earliest = (...values: (number | null)[]) => {
  const next = Math.min(...values.map((value) => value ?? Infinity));
  return Number.isFinite(next) ? next : null;
};

type StatusWithReplacement = FavoriteProductStatus & { currentReplacementUsed?: boolean };

function readStatus(env: Env, subject: string, now: number): StatusWithReplacement {
  const context = favoriteShopContext(env.storage);
  const projection = projectFavoriteProduct(env.storage, subject, {
    enabled: env.features.favoriteProduct,
    resetRevision: env.favoriteProductReset,
    now,
    images: { shopId: env.shop.id, origin: env.media.MEDIA_PUBLIC_URL },
  });
  if (!projection)
    return {
      ...context,
      program: null,
      programRevision: null,
      choiceRevision: 0,
      hasSelection: false,
      current: null,
      future: null,
      nextChangeAt: null,
      changeAllowedAt: null,
      activeProductId: null,
      participation: null,
      canChoose: false,
      canChange: false,
      canRenew: false,
      reason: "program-disabled",
    };
  const { current, future, changeAllowedAt } = projection;
  const participation = favoriteParticipation(
    env.storage,
    subject,
    projection.program.threshold,
    context.timeZone,
    now,
  );
  const hasSelection = !!(current || future);
  const participationReason = purchaseReason(participation);
  const canChoose = participationReason === null;
  const unavailable = !!(future?.unavailable || (current?.unavailable && !projection.currentReplacementUsed));
  const awaiting = changeAllowedAt !== null && changeAllowedAt > now;
  const midnight = participation
    ? shopDayStart(calendarDate(shopDateTime(now, context.timeZone).date, 1), context.timeZone)
    : null;
  return {
    ...projection,
    ...context,
    hasSelection,
    participation,
    canChoose: !hasSelection && canChoose,
    canChange: hasSelection && canChoose && (!awaiting || unavailable),
    canRenew:
      canChoose && !!current && !future && !current.unavailable && current.endAt !== null && current.endAt <= now,
    nextChangeAt: earliest(projection.nextChangeAt, awaiting ? changeAllowedAt : null, midnight),
    reason: participationReason ?? (unavailable ? "unavailable" : awaiting ? "change-too-early" : null),
  };
}

export function favoriteStatus(env: Env, subject: string, now = Date.now()): FavoriteProductStatus {
  const { currentReplacementUsed: _, ...status } = readStatus(env, subject, now);
  return status;
}

const variantPriceRevision = (variant: FavoriteVariant, currency: string) =>
  JSON.stringify([currency, variant.id, variant.baseMinor, variant.priceMinor, variant.expectedMinor, variant.reason]);

function purchaseReason(participation: FavoriteProductStatus["participation"]) {
  if (!participation || participation.missingMinor === 0) return null;
  return participation.missingMinor === null ? "purchases-uncertain" : "purchases-required";
}

function actionReason(
  state: FavoriteProductStatus,
  productId: string,
  action: FavoriteChoiceInput["action"],
  noop: boolean,
  now: number,
): FavoriteChoiceReason {
  if (noop) return null;
  if (
    action === "renew" &&
    (state.current?.productId !== productId ||
      state.future ||
      state.current?.endAt === null ||
      (state.current?.endAt ?? Infinity) > now)
  )
    return "not-renewable";
  const participationReason = purchaseReason(state.participation);
  if (participationReason) return participationReason;
  if (
    action === "choose" &&
    state.current?.productId === productId &&
    !state.future &&
    state.activeProductId !== productId &&
    !state.current.unavailable
  )
    return "not-renewable";
  return action === "choose" && state.hasSelection && !state.canChange ? "change-too-early" : null;
}

function confirmation(
  env: Env,
  state: FavoriteProductStatus,
  variantId: string,
  action: FavoriteChoiceInput["action"],
  now: number,
) {
  const { program, programRevision, choiceRevision, current, future, currency, timeZone, participation, canRenew } =
    state;
  if (!program || programRevision === null) throw new ApiError("FEATURE_DISABLED", "Программа отключена");
  const product = favoriteProductByVariant(env, program, variantId, currency, now);
  const variant = product?.variants.find((value) => value.id === variantId);
  if (!product || !variant || !assortmentContains(program, product.productId))
    throw new ApiError("FAVORITE_PRODUCT_UNAVAILABLE", "Товар недоступен");
  const terms = { startMode: program.startMode, durationDays: program.durationDays, changeDays: program.changeDays };
  const calendar = selectionCalendar(now, timeZone, terms);
  const existing =
    current?.productId === product.productId && state.activeProductId === product.productId
      ? current
      : future?.productId === product.productId && !future.unavailable
        ? future
        : null;
  const noop = action === "choose" && !!existing;
  const nextChangeAt =
    action === "renew" ? Math.max(state.changeAllowedAt ?? 0, calendar.nextChangeAt) : calendar.nextChangeAt;
  const assignment: FavoriteAssignment =
    noop && existing
      ? existing
      : {
          productId: product.productId,
          confirmedAt: now,
          startAt: calendar.startAt,
          endAt: calendar.endAt,
          nextChangeAt,
          timeZone,
          terms,
          programRevision,
        };
  // For "immediate", confirm the date boundaries, not an arbitrary preview timestamp.
  const calendarRevision = JSON.stringify([
    timeZone,
    action,
    calendar.startDate,
    calendar.endAt,
    nextChangeAt,
    current?.startAt,
    future?.startAt,
  ]);
  const reason = actionReason(state, product.productId, action, noop, now);
  const response: FavoriteConfirmation = {
    product,
    currency,
    input: {
      action,
      productId: product.productId,
      variantId,
      programRevision,
      choiceRevision,
      priceRevision: variantPriceRevision(variant, currency),
      calendarRevision,
    },
    assignment,
    current,
    future,
    participation,
    reason,
    canConfirm: reason === null,
    canRenew,
  };
  return { response, noop };
}

export function favoriteConfirmation(
  env: Env,
  subject: string,
  variantId: string,
  action: FavoriteChoiceInput["action"],
  now = Date.now(),
) {
  return confirmation(env, favoriteStatus(env, subject, now), variantId, action, now).response;
}

export function writeFavoriteChoice(env: Env, subject: string, input: FavoriteChoiceInput, now = Date.now()) {
  const { currentReplacementUsed, ...state } = readStatus(env, subject, now);
  if (!state.program) throw new ApiError("FEATURE_DISABLED", "Программа отключена");
  if (state.programRevision !== input.programRevision || state.choiceRevision !== input.choiceRevision)
    throw new ApiError("VERSION_CONFLICT", "Условия или выбор изменились. Проверьте сводку", state);
  const { response, noop } = confirmation(env, state, input.variantId, input.action, now);
  if (response.product.productId !== input.productId)
    throw new ApiError("FAVORITE_PRODUCT_UNAVAILABLE", "Товар недоступен");
  if (response.input.priceRevision !== input.priceRevision)
    throw new ApiError("PRICE_CHANGED", "Цена изменилась. Проверьте сводку", response);
  if (response.input.calendarRevision !== input.calendarRevision)
    throw new ApiError("VERSION_CONFLICT", "Даты изменились. Проверьте сводку", response);
  if (response.reason === "purchases-uncertain")
    throw new ApiError("FAVORITE_PURCHASES_UNCERTAIN", "Не удалось точно проверить давние покупки", response);
  if (response.reason === "purchases-required")
    throw new ApiError("FAVORITE_PURCHASES_REQUIRED", "Сначала совершите покупки на необходимую сумму", response);
  if (response.reason === "change-too-early")
    throw new ApiError("FAVORITE_CHANGE_TOO_EARLY", "Пока нельзя заменить любимый товар", response);
  if (response.reason === "not-renewable")
    throw new ApiError("FAVORITE_NOT_RENEWABLE", "Сейчас этот выбор нельзя продлить", response);
  if (noop) return state;
  const { assignment } = response;
  const pending = assignment.startAt > now;
  persistChoice(env.storage, subject, {
    revision: input.choiceRevision + 1,
    current: pending ? withoutDisplay(state.current) : assignment,
    future: pending ? assignment : null,
    changeAllowedAt: assignment.nextChangeAt,
    currentReplacementUsed: pending && (currentReplacementUsed || state.current?.unavailable) ? true : undefined,
    event: { action: input.action, reason: state.reason === "unavailable" ? "unavailable" : null, at: now },
  });
  env.changes.pricingCustomer = subject;
  return favoriteStatus(env, subject, now);
}
