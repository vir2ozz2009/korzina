# PROD-FINISH · PF-C: CPU Prod

Read-only проверка 01.12.2026, аккаунт `2dfac424ca4eaffa25ca82089bf82132`, Worker `korzina-stable`. Основа задачи: [PF-C / К4](../tasks/PROD-FINISH.md), код для просмотра — `4db4e63`. Prod, тариф, наблюдаемость и ресурсы не изменялись; HTTP-запросы к приложению и нагрузочный тест не выполнялись.

## Тариф Workers

| Проверка Cloudflare API | Результат |
|---|---|
| `GET /accounts/{id}/workers/account-settings` | `default_usage_model: "standard"` (предыдущая read-only проверка этого же исполнения) |
| `GET /accounts/{id}/workers/standard` | `success: true`, `result: {"standard": true}` |
| `GET /accounts/{id}` | В `settings` нет тарифа Workers |
| `GET /accounts/{id}/subscriptions` | В предыдущей проверке дважды `Authentication requested accepted retry`; список подписок не получен, повтор прекращён |
| `GET /accounts/{id}/workers/limits` | HTTP 404, лимитов не вернул |

**Фактическая подписка Free/Paid не подтверждена.** `standard` — модель использования; её нельзя выдавать за полученную запись платной подписки. Endpoint `/workers/standard` не описан в доступной OpenAPI-схеме. [Официальная pricing](https://developers.cloudflare.com/workers/platform/pricing/) связывает доступ к Standard с Paid, но полученные ответы не показывают активную подписку и её условия. Для окончательного подтверждения нужен read-only список subscriptions / экран Workers plan. Минимальное право документированного subscriptions API — `Billing Read`; новый токен не создавался.

Дополнительно проверен официальный `cloudflare/workers-sdk`, чтобы установить смысл endpoint, а не только сопоставить название с pricing:

- В [Wrangler 3.30.0, `standardPricingWarning`, строки 41–61](https://github.com/cloudflare/workers-sdk/blob/45b14fca9ec1fdb092b0ba492c7bf89a10fc994a/packages/wrangler/src/deploy/index.ts#L41-L61) ответ `/workers/standard` с `standard: true` означает «you have opted into Workers Standard pricing». Это проверка включения модели Standard pricing, а не функция `isWorkersPaid` / проверка активной подписки. [Строки 29–37](https://github.com/cloudflare/workers-sdk/blob/45b14fca9ec1fdb092b0ba492c7bf89a10fc994a/packages/wrangler/src/deploy/index.ts#L29-L37) отключают эту проверку после 01.03.2024: исторический механизм миграции модели.
- В [актуальном SDK `3d78112c`, тест `init`, строки 843–853](https://github.com/cloudflare/workers-sdk/blob/3d78112c0dd8a75235963e4d76424940db74cafd/packages/wrangler/src/__tests__/init.test.ts#L843-L853) тот же ответ моделируется как `standard = (script.usage_model === "standard")`. В прочитанном актуальном исходнике рабочего вызова endpoint нет; оставшийся тест не подтверждает биллинг аккаунта.

Таким образом, ответ API и SDK подтверждают **Standard pricing enablement**, но не закрывают остаток Free/Paid. `default_usage_model: standard` аккаунта и такой же `usage_model` у demo не являются независимыми доказательствами подписки.

По [актуальным limits](https://developers.cloudflare.com/workers/platform/limits/#cpu-time), прочитанным 01.12.2026: Free — 10 мс на HTTP-запрос; Paid — по умолчанию 30 с, до 5 мин. Cloudflare допускает редкие превышения внутри isolate; при постоянном превышении завершает выполнение с `exceededCpu` / Error 1102. Поэтому отсутствие ошибок и отдельные значения >10 мс сами по себе тариф не доказывают.

## Суточная CPU-метрика

Повторён `POST /graphql`, интервал **[30.11.2026 00:00, 01.12.2026 00:00) UTC**, только `korzina-stable`:

```graphql
query {
  viewer {
    accounts(filter: {accountTag: "2dfac424ca4eaffa25ca82089bf82132"}) {
      workersInvocationsAdaptive(limit: 100, filter: {
        scriptName: "korzina-stable",
        datetime_geq: "2026-11-30T00:00:00Z",
        datetime_lt: "2026-12-01T00:00:00Z"
      }) {
        dimensions { status }
        sum { requests errors }
        quantiles { cpuTimeP50 cpuTimeP99 }
      }
    }
  }
}
```

| Статус | Запросы | Ошибки | p50 CPU, мс | p99 CPU, мс |
|---|---:|---:|---:|---:|
| `success` | 1451 | 0 | 1,223 | 16,212 |
| `clientDisconnected` | 30 | 0 | 2,215 | 36,585 |
| `responseStreamDisconnected` | 3 | 0 | 19,397 | 35,971 |

Всего 1484 запроса, `sum.errors = 0`. Строки `exceededCpu` нет. GraphQL вернул CPU в мкс (1223/16212, 2215/36585, 19397/35971), в таблице деление на 1000. Это квантили отдельных статусов, **не общий p99**. У отключившихся запросов малая выборка; эти исходы не равны ошибке лимита. Adaptive-агрегация не даёт из этого запроса соответствия CPU ↔ маршрут и не доказывает запас под будущую нагрузку.

## Маршруты: доступная выборка

`POST /accounts/{id}/workers/observability/telemetry/query`, `dry: true` (без сохранения запроса), интервал **30.11.2026 00:00 — 01.12.2026 07:00 UTC**. Run `o6ewxscqsy49fzwu80hm7k9t`; `abr_level: 1`. Тело воспроизводимой агрегации:

```json
{
  "queryId": "pf-c-cpu-trace-20261201",
  "view": "calculations", "dry": true,
  "chartType": "aggregate", "ignoreSeries": true, "limit": 30,
  "timeframe": {"from": 1795996800000, "to": 1796108400000},
  "parameters": {
    "filters": [
      {"key":"cloudflare.script_name","operation":"eq","type":"string","value":"korzina-stable"},
      {"key":"cpu_time_ms","operation":"exists","type":"number"}
    ],
    "filterCombination": "and",
    "calculations": [
      {"operator":"count","alias":"n"},
      {"operator":"p99","key":"cpu_time_ms","keyType":"number","alias":"p99"},
      {"operator":"max","key":"cpu_time_ms","keyType":"number","alias":"max"}
    ],
    "groupBys": [{"type":"string","value":"url.path"}],
    "orderBy": {"value":"max","order":"desc"}
  }
}
```

Из `result.calculations[].aggregates`, без query strings и содержимого запросов:

| Путь | n | Максимум CPU, мс |
|---|---:|---:|
| `/api/platform/bootstrap/challenge` | 1 | 14 |
| `/api/profile/public-offers` | 1 | 5 |
| `/api/seller/payments/settings` | 1 | 5 |
| `/api/catalog/document` | 1 | 4 |
| `/api/seller/orders/workday` | 1 | 3 |
| `/favicon.ico` | 1 | 3 |
| `/api/orders/chat` | 1 | 2 |
| `/api/cart` | 2 | 2 |
| `/api/favorites` | 1 | 2 |
| `/api/auth/contact` | 1 | 1 |

Всего **11 наблюдений**, при таком n возвращённый p99 равен максимуму; это не надёжный p99 маршрута и не полный рейтинг тяжёлых маршрутов. В конфигурации traces sampling 1%, logs sampling 100%, но `invocationLogs: false`. Повторная агрегация с фильтрами `$workers.scriptName = korzina-stable` и `$workers.cpuTimeMs exists` за тот же период дала **count = 0**, поэтому CPU всех запросов по путям из invocation logs получить нельзя. Наличие ключей в общем словаре телеметрии не означает наличие этих записей у этого Worker.

## Решение и остаток

Из доступной выборки самый тяжёлый — `/api/platform/bootstrap/challenge`, 14 мс в одном наблюдении. Просмотрен его обработчик в `server/platform/admin/bootstrap.ts`: проверки конфигурации, генерация nonce, cookie и JSON; CPU-профиля или повторяемого дорогого участка нет. Доказанной простой причины не найдено. **Оставить runtime как есть**; измерения «после» отсутствуют, поскольку исправления не делались. Снижение криптографических гарантий или изменение rate limit ради единичной точки не обосновано.

PF-C имеет измеренный итог по К4, но **подтверждение тарифа остаётся открытым**. Следующий минимальный шаг — read-only подтверждение подписки владельцем/сессией с `Billing Read`. Если это Free и хвост >10 мс повторяется либо появляется `exceededCpu`, отдельно согласовать ограниченный сбор invocation CPU по маршрутам / CPU profile, затем исправлять доказанный участок и сравнить тот же сценарий до/после. Включение логов на Prod и переход на Paid здесь не выполнялись. Текущие данные не обосновывают общий рефакторинг или вывод о ёмкости 100 магазинов.
