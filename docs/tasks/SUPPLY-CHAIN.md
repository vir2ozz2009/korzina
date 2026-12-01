# SUPPLY-CHAIN

Источник: технический аудит 01.12.2026 (1af9ba8). Статус: одобрено Андреем 01.12.2026 к выполнению сейчас

Объём: закрепить все внешние Actions по полному SHA с комментарием версии; сохранить контракт проверок workflow; добавить еженедельный Dependabot для npm и github-actions с группировкой и единое правило фиксации версий. Продуктовый код не менять. Видимость репозитория и README — отдельное решение Андрея.

## Реализация

- Все 6 workflow используют полные SHA текущих `v4`, сверенные через `git ls-remote` с репозиториями издателей 01.12.2026: checkout `v4.4.0`, setup-node `v4.4.0`, upload-artifact `v4.6.2`, download-artifact `v4.3.0`. Локальная ссылка на regressions остаётся относительной.
- [ci-workflows.test.ts](../../scripts/ci-workflows.test.ts) проверяет SHA/комментарии всех workflow и допуск PR Dependabot к тому же штатному Check, что и `task/*`. Состав проверок и итоговый gate сохранены.
- [Dependabot](../../.github/dependabot.yml): оба ecosystem, понедельник 06:00 Europe/Moscow, отдельная группа всех обновлений для каждого ecosystem; без auto-merge.
- Прямые npm-зависимости закреплены на уже установленных lock-версиях; транзитивное дерево и integrity не меняются. `.npmrc` сохраняет точные версии при добавлении пакетов. Единый источник правила — [CONVENTIONS](../CONVENTIONS.md#версии-зависимостей).

## Результат

[PR #503](https://github.com/vir2ozz2009/korzina/pull/503) влит в main: `f58a1a814d77a5cc17c4a75fb371e24f46f9410d`.

- `npm run check:fast` — PASS; `npm run test:related` — 201 файл, 685 тестов PASS. Две новые проверки workflow воспроизвели FAIL до правок; после правок `ci-workflows.test.ts` — 11/11 PASS.
- [Штатный Check](https://github.com/vir2ozz2009/korzina/actions/runs/46592557436) — PASS: code, preview, browser core/promo/purchase/telegram, обе группы UI и local; финальный gate зелёный. Состав обязательных проверок не ослаблен.
- Workers Builds `26e97e87-5970-4b49-b00c-92fb703d664c` — success для main `f58a1a814d77a5cc17c4a75fb371e24f46f9410d`. Журнал: подготовка platform → deploy → `Deployment smoke OK`. HTML demo независимо подтвердил тот же полный SHA.
- [Выпускной Demo smoke](https://github.com/vir2ozz2009/korzina/actions/runs/46593089502) — PASS на том же SHA: ready/catalog, браузерные release и purchase; SHA проверен до и после сценариев.

В PR #503 README и видимость репозитория сохранены. Операций с prod, Lavka, платными ресурсами и удаления данных не было; в stable-release.yml изменены только SHA Actions, сам выпуск не запускался.

Репозиторий публичный по решению Андрея 01.12.2026: секретов и данных покупателей в нём нет; при закрытии учесть лимит минут Actions и защиту веток на платном тарифе GitHub. После завершения INFRA-CODE п. 1 и SUPPLY-CHAIN технический аудит не продолжать; вернуться к продуктовым блокам по отдельному заданию.

Включён в [Prod-выпуск `35096f490bf78bba7f115a1c2e495fffb8605515`](../progress/PROD-FINISH.md) 01.12.2026: [promote 46608253820](https://github.com/vir2ozz2009/korzina/actions/runs/46608253820), личное approval Андрея, штатный release/smoke PASS. Отдельных новых прикладных изменений SUPPLY-CHAIN не добавлял.
