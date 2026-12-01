# INFRA-CODE

Источник: технический аудит 01.12.2026 (1af9ba8). Статус: одобрено Андреем 01.12.2026 к выполнению сейчас

Объём: только пункт 1; DNS/маршруты в коде и упрощение выпуска — позже.

## 1. Миграции platform перед выпуском demo

Проверить фактическую команду Workers Builds и применение миграций D1 platform до публикации кода; при отсутствии исправить порядок. Закрепить правило расширяющих миграций. Продуктовый код не менять.

**Проверено 01.12.2026:** Cloudflare API для Worker `korzina-demo`, tag `b669f60f37d6452cbaaf57b01c750396`, trigger `2b44b3be-dabc-4d66-920d-61fda35e0ffa`: ветка `main`, build `npm run build`, deploy:

```sh
npm run platform:setup && npx cf deploy --prebuilt && if [ -f scripts/deployment-smoke.ts ]; then npm run smoke:demo; fi
```

[platform-setup.ts](../../scripts/platform-setup.ts) без `--seed` вызывает `applyMigrations`; [platform-cli.ts](../../scripts/platform-cli.ts) применяет `server/platform/migrations` через `cf d1 migrations apply`. [platform-target.ts](../../scripts/platform-target.ts) разрешает удалённую demo D1 только из `main`; целевая БД — `korzina-demo-platform` (`82d6fc73-a04e-4014-bdb5-191b27caf6a5`). Ошибка миграций останавливает deploy благодаря `&&`.

Доказательство выполнения: build `2d9423c0-c0bc-4dbc-b3f5-a6890f2110e2`, main `fbbc90ccadf87582bb6f576ba6db60a2116ef63a`, результат `success`. В журнале: `Платформа demo готова.` → `Deployed korzina-demo triggers` → `Deployment smoke OK: https://demo.korzina.app (health, UI-kit, shop=test2, JS)`. Это подтверждает выполнение шага миграций, но не наличие новых SQL в этой сборке.

Результат: порядок уже корректен, настройки и runtime-код не менялись. Правило «миграции D1 только расширяющие» — [ARCHITECTURE §5](../ARCHITECTURE.md#5-модель-данных-верхний-уровень). Документальная задача: diff/ссылки и штатный docs-only Check; новый demo для неё не требуется.

Закрыто: [PR #502](https://github.com/vir2ozz2009/korzina/pull/502), main `4deb0f545503d49e475678844a2112b094bcecb7`; [штатный docs-only Check PASS](https://github.com/vir2ozz2009/korzina/actions/runs/46591865201). Дополнительно текущий demo `fbbc90ccadf87582bb6f576ba6db60a2116ef63a` прошёл read-only deployment smoke из Cloud-окружения (`node --use-env-proxy scripts/deployment-smoke.ts`). Пункты 2–3 не выполнялись.
