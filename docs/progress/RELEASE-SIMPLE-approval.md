# RELEASE-SIMPLE · условия первого включения

30.11.2026. Материал для решения Андрея, **не разрешение на включение**.
Основание: [одобренная спецификация](../specs/simple-release.md), §§4, 6–8;
[PR #447](https://github.com/vir2ozz2009/korzina/pull/447), ветка `task/release-simple`,
проверенный здесь исходный HEAD `0cb9255b8581e1c07d9997ed42da560cef69d28e`.

Текущее поручение — сохранить этот документ. Код, CI, настройки GitHub и Cloudflare,
данные, DNS и маршруты не менять; PR не вливать, demo/stable не публиковать,
повторную инвентаризацию не запускать. Сохранение файла не одобряет ресурсы,
конкретный кандидат или запуск environment.

## D1: актуальный лимит и необходимость второй базы

По сообщению Андрея две D1 старого стенда L2 удалены: **занято 6/10**.
Это актуальная исходная величина плана, без повторного чтения Cloudflare.
После создания `korzina-stable-platform` и `korzina-stable-restore-platform`
будет **8/10, останется 2 свободных места**. Старое число 8/10 до создания
в [перечне ресурсов](RELEASE-SIMPLE-resources.md) устарело; вывод об исчерпании
лимита после двух новых D1 также больше не действует. Удаления и смена тарифа не нужны.

Вторая D1 нужна для **изолированного восстановления платформы**, а не для возврата
версии Worker: возврат по П-05/Р7 сохраняет текущие данные и не восстанавливает
старую копию базы. Спецификация RELEASE-SIMPLE не предписывает две D1 и не требует
запускать восстановление из копии до первого выпуска. Поэтому отложить вторую базу
допустимо по этой спецификации при сохранении её требований к данным и возврату;
это не отменяет других действующих требований к резервированию и восстановлению.

**Текущий код PR, однако, требует обе базы уже при первом запуске:**
[stableD1Ids](../../server/platform/config.ts) проверяет два разных новых ID;
[production-конфигурация](../../cloudflare.config.ts) привязывает `RESTORE_PLATFORM`;
[проверка артефакта](../../scripts/release-build-verify.ts) требует обе привязки;
[bootstrap](../../scripts/release-live-bootstrap.ts) проверяет пустоту обеих D1.
Фиктивный ID, ID demo/старого prod или ID основной базы вместо restore не подходят.
Запуск с одной D1 потребует отдельного изменения этих зависимостей и соответствующих
проверок; в текущем поручении это не выполняется и готовность такого режима не заявляется.

**План первого включения без изменения кода — две стабильные D1, итог 8/10 и резерв 2.**
Технической необходимости откладывать вторую базу из-за лимита теперь нет.

## GitHub: какие права отсутствуют

Проверено чтением GitHub API 30.11.2026. У установки `chatgpt-codex-connector`
для `vir2ozz2009` перечислены `contents:write`, `actions:write`, `workflows:write`,
`pull_requests:write`, `issues:write`, `checks:read`, `statuses:read`, `metadata:read`.
Перечисленные ниже разрешения в установке отсутствуют. Права владельца репозитория
(`admin:true`) не расширяют разрешения токена интеграции.

| Отсутствующее разрешение | Что блокирует / подтверждение |
|---|---|
| **Administration** (`administration`) | Создание и настройку защиты environment `stable-release`; нужна запись. Даже чтение `/actions/permissions` и `/branches/main/protection` возвращает 403 `Resource not accessible by integration`, заголовок требует `administration=read`. |
| **Variables** (`actions_variables`) | Чтение/запись repository Actions variables; GET `/actions/variables` возвращает 403 и требует `actions_variables=read`. Для установки значений нужна запись. |
| **Environments** (`environments`) | Управление secrets/variables environment; для записи защищённых stable secrets нужна запись. Отсутствие права установлено по permissions установки, не по 404 несуществующего environment. |
| **Secrets** (`secrets`) | Repository Actions secrets: GET `/actions/secrets` возвращает 403 и требует `secrets=read`. Это отдельное разрешение; для предложенного хранения stable secrets внутри environment расширять repository Secrets не требуется. |

GET `/environments` успешен и возвращает `total_count: 0`; `stable-release` ещё нет.
Права Contents для записи документа и Actions/Workflows для обычной работы с CI есть.
Причина блокировки настройки выпуска — разрешения приложения, а не запрет записи ветки.
Запросы создания/изменения настроек для проверки прав не выполнялись.

## Минимальное действие Андрея перед включением

Один раз настроить GitHub вручную в
[Settings → Environments](https://github.com/vir2ozz2009/korzina/settings/environments)
и [Settings → Secrets and variables → Actions](https://github.com/vir2ozz2009/korzina/settings/secrets/actions):

1. Создать `stable-release`: обязательный reviewer — только Андрей, admin bypass
   выключен, разрешена только ветка `main`.
2. Задать repository variables: `STABLE_APPROVER_ID=119418392`,
   `STABLE_PLATFORM_D1_ID`, `STABLE_RESTORE_D1_ID`; реальные ID появятся после
   отдельно разрешённого создания баз. `STABLE_BOOTSTRAP_APPROVED=yes` — только
   на согласованные bootstrap/initialize, затем убрать; `RELEASE_SMOKE_SHOP` —
   после создания учебного стабильного магазина.
3. Поместить в environment secrets: `STABLE_CLOUDFLARE_TOKEN`,
   `STABLE_MEDIA_SIGNING_KEY`, `STABLE_BOOTSTRAP_TELEGRAM_CLIENT_ID`,
   `STABLE_ADDRESS_READ_TOKEN`, `STABLE_ENCRYPTION_KEY`,
   `STABLE_PLATFORM_ADMIN_TELEGRAM_IDS`. Значения не отправлять в чат и Git.

Это минимальный путь без нового PAT и расширения прав приложения. Альтернатива для
автоматической настройки — отдельный доступ только к этому репозиторию с записью
Administration, Variables и Environments; repository Secrets для указанной схемы
не нужны. Разрешения GitHub сами по себе не являются одобрением первого включения.
Сейчас выполнять эту настройку не поручено; неполные значения заранее не подставлять.

## План первого включения · пока не выполнялся

Конкретный перечень — [ресурсы и порядок включения](RELEASE-SIMPLE-resources.md),
с поправкой D1 выше: Worker `korzina-stable`, его Shop/RestoreShop, две D1,
четыре стабильных R2, `console.korzina.app`, `media-stable.korzina.app`,
согласованные исключения, DNS и wildcard route. Данные demo не копировать;
старые prod ID не использовать, Lavka и чужие назначения сохранять.

После отдельного разрешения ресурсов и публикации: учесть принятый актуальный main/13.1,
получить demo SHA и успешный Demo smoke именно этого SHA, подготовить указанные
ресурсы и GitHub, выполнить одобренный bootstrap только для console, затем отдельно
одобренный initialize с исключениями до wildcard. Сохранить ID/версии и baseline;
после этого выполнить реальные Р1–Р9, включая создание учебного магазина через
стабильную админку и возврат с сохранением данных. Штатные проверки идентичности,
лимитов и защищённых назначений перед реальной записью сохраняются; сейчас они
не запускались, повторная инвентаризация не назначается этим документом.

Проверки кода и Check исходного SHA остаются доказательствами только своей версии
([отчёт](RELEASE-SIMPLE.md)). Этот документ не подтверждает фактические DNS/TLS,
настройку environment, готовность stable или прохождение Р1–Р9.
