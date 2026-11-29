# Правила кода

Технический справочник для затронутого кода на этапе Разработчика; не общий регламент остальных ролей.

## Экраны (маршруты)

Файл маршрута тонкий: до ~60 строк, без бизнес-логики и своей вёрстки состояний. Маршрут, шаблон и переход экрана берутся из `docs/design-system/navigation.md`.

```tsx
export const Route = createFileRoute('/(shop)/product/$slug')({
  staticData: { transition: 'push', title: 'Товар' },
  loader: ({ context, params }) => context.qc.ensureQueryData(productQuery(params.slug)),
  component: ProductScreen,
})

function ProductScreen() {
  const { slug } = Route.useParams()
  const q = useProduct(slug)               // features/catalog/api.ts
  return (
    <Screen header={<Header back share fav />} footer={<BuyBar sku={...} />}>
      <QueryBoundary query={q}>{(p) => <ProductView product={p} />}</QueryBoundary>
    </Screen>
  )
}
```

- `Screen`, `Header`, `QueryBoundary` и `Sheet` уже умеют безопасные зоны, прокрутку, скелетоны, «пусто», «ошибка + повтор» и кнопку «Назад» в Telegram.
- Тип перехода задаётся только в `staticData.transition`: `push` | `sheet` | `tab` | `fade` | `none`. Компонент страницы анимацию не пишет.
- Модальные шаги — это маршруты-шторки (`transition: 'sheet'`) или `<Sheet>`. На шторку можно сослаться по ссылке и закрыть кнопкой «Назад».

## Данные на клиенте

- Все запросы — в `features/<x>/api.ts`: `xxxQuery()` (queryOptions) + `useXxx()` + мутации. Компоненты не вызывают `fetch` и `client` напрямую.
- Клиент API: `export const api = hc<AppType>('/api')`. Типы ответа берутся из сервера, вручную не дублируются.
- Ключи Query — фабрики в `api.ts` (`catalogKeys.product(slug)`).
- Мутации корзины оптимистичные, с откатом при ошибке. Мутации денег и заказа не оптимистичные, показывают ожидание.
- Глобальное клиентское состояние — только UI (открыта ли шторка, тема). Корзина, избранное и профиль лежат на сервере, в localStorage — только гостевой кеш.

## Сервер

- Модуль: `server/modules/<x>/routes.ts` (Hono, zod-валидация) + `service.ts` (логика) + `<x>.test.ts`.
- Изменяющая команда: принимает `Idempotency-Key`, проверяет права и `expectedVersion`, выполняется в одной транзакции DO, пишет `order_events`/`outbox` в той же транзакции. Внешние вызовы (Telegram, оплата) — только из outbox через очередь.
- Ошибки: один формат `{ error: { code, message, details? } }`. Коды в `src/shared/errors.ts` (`STOCK_CHANGED`, `PRICE_CHANGED`, `VERSION_CONFLICT`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION`...). Клиент показывает их через общий `ErrorView` или тост.
- Деньги: целые числа в минимальных единицах (`price_minor`) + `currency`. Арифметика только через `src/shared/money.ts`. Никакого `float` и `* 100` в коде фич.
- Время: хранить UTC; день, слот и часовой пояс магазина — отдельными полями.

## Стиль

- TypeScript strict, без `any`. Именованные экспорты. Компонент — PascalCase-файл, хук — `useX.ts`.
- Цвета, радиусы, тени и шрифты — только токены (`bg-primary`, `rounded-card`). Жёсткие hex и px в фичах запрещены; исключение — значение в `src/ui` с комментарием.
- Тексты интерфейса — на русском, в компоненте рядом (i18n не делаем до решения Андрея).
- Не оставляй мёртвый код, закомментированные блоки и TODO без ID задачи.

## Тесты

- `model.ts` и `service.ts` — юнит-тесты Vitest на каждое правило из карточки задачи.
- API — тесты с настоящим DO и D1 (`@cloudflare/vitest-plugin`), включая изоляцию двух магазинов, когда это затрагивает задача.
- UI — не тестируем снимками. Необходимость дополнения сквозных Playwright-сценариев определяется пробелом покрытия по TESTING §2/§8; пометка `e2e` служит выбору CI, не является основанием писать лишний тест.
- Команды, бюджет и объём проверки — `docs/TESTING.md` §1–3; полный Check выполняет CI на актуальном SHA.

## Описание магазина (shop-spec)

Каждая задача, которая добавляет данные магазина (каталог B1, доставка и расписание S4, оплата S5, данные и оформление S6 и т. д.), в том же коммите добавляет их раздел в `src/shared/contracts/shop-spec.ts`: поля, стабильный `key` для записей списков, описание поля на русском (оно попадёт в инструкцию для нейросети). Проверять действующие импорт/экспорт и потребителей AD4 при изменении схемы.

## Автоматическая проверка архитектуры (`npm run check:arch`)

Скрипт `scripts/check-arch.ts` использует `scripts/arch-rules.ts` и `scripts/file-length-baseline.ts`. Падает, если:
- в `src/features/**`, `src/routes/**` или `src/ui/**` есть hex/rgb-цвет (цвета — только в `tokens.css` и `theme-presets.ts`), а также `text-white` на `bg-primary` (нужен `text-primary-foreground`), `px` в произвольных классах Tailwind (`w-[123px]`) или inline `style` с цветом;
- фича импортирует внутренности другой фичи (`features/a/...` → `features/b/ui/...`); общее — только через `src/ui`, `src/shared`, `features/<x>/index.ts`;
- клиентский код импортирует `server/**` (кроме единственного стираемого `import type { AppType }` в `src/shared/api.ts` для Hono RPC), а сервер — `src/features/**`;
- исходный файл (`[cm]?[jt]sx?`, CSS) длиннее 250 строк, кроме точных путей из `scripts/file-length-baseline.ts`: для них превышение 250 до индивидуального потолка даёт предупреждение, превышение потолка — ошибку. Потолки снижать при разделении; документация этим правилом не ограничена. Цель небольших модулей остаётся ~200 строк;
- в маршруте есть `fetch(` или прямой вызов `api.`;
- в коде фич есть арифметика денег вне `money.ts` (`* 100`, `/ 100`, `toFixed`);
- в `src/**` есть `.css`, кроме `src/styles/tokens.css` и `src/styles/main.css`: **стили — только Tailwind-классы на токенах в компонентах**; размеры и геометрия — токенами в `tokens.css`.

Исключение добавляется только в список скрипта с ID задачи и причиной.

## Git

- Ветка `task/<ID>-<кратко>`, коммиты `<ID>: что сделано`. Один PR — одна задача (`docs/tasks/<ID>.md`).
- В `main` вливаем после зелёного обязательного `check`. Выпуск и demo проверяет Разработчик для runtime-изменений; docs-only — без runtime по TESTING §1.
