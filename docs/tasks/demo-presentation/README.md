# DEMO-PRESENTATION · пакетный инструмент

Фиксированная цель: `https://demo.korzina.app`, `lavka`, `korzina-demo-lavka`. Код не входит в приложение, миграции или production seed. Текущие результаты и непроверенный остаток — [в передаче](../../progress/DEMO-PRESENTATION.md).

Оригиналы, архивы, резервные копии, сессии и журнал хранить **вне checkout**, в приватном каталоге. Сохранять один и тот же журнал: он содержит постоянные media keys, ID и синтетические гостевые сессии. Не публиковать его в PR. Удаление журнала или запуск от другого аккаунта не являются способом обновить набор.

## Проверка материалов и локальная репетиция

```sh
umask 077
python3 docs/tasks/demo-presentation/check-assets.py /private/archives/korzina-demo-assets-part-0{1,2,3,4}-of-04.zip --output /private/demo-assets
node --test scripts/demo-presentation/guards.test.mjs
bash docs/tasks/demo-presentation/rehearse-local.sh /private/demo-assets
```

Нужны установленные npm-зависимости и Pillow. Репетиция читает оригиналы, делает временные миниатюры, выполняет один сквозной API-тест и убирает временные файлы из checkout. Он проверяет все 36 отзывов, потерянные ответы и неизменность таблиц после повторного запуска. Это не live и не UI-приёмка.

## Dry-run

С действующей штатной сессией продавца, сохранённой локально обычным browser `storageState` (права файла `600`):

```sh
node --use-env-proxy scripts/demo-presentation/import.mjs \
  --assets /private/demo-assets --journal /private/demo-import.json \
  --session /private/demo-session.json
```

Без seller-сессии доступен **только dry-run** по приватной инвентаризации, полученной адресным чтением Cloudflare. Формат: `{target:{id:"korzina-demo-lavka"},source:"cloudflare-read-only",observedAt:"...",inventory:{products:[],categories:[],collections:[],banners:[]}}`. Строки соответствуют seller API; поля — `id`, `name/title`, `revision/version`, `status/visible/published`, у категорий `parentId`. Это снимок для плана, не источник полномочий записи.

```sh
node --use-env-proxy scripts/demo-presentation/import.mjs \
  --assets /private/demo-assets --journal /private/demo-import.json \
  --inventory /private/demo-inventory.json
```

В обоих случаях проверяются закреплённый SHA списка, SHA каждого файла, PNG/manifest/карта галерей и связи контента. Dry-run не делает POST/PUT, не создаёт журнал или lock. `--inventory` запрещён вместе с `--apply`. План показывает создание, сохранение уже импортированного и адресное скрытие; обновлений старых карточек не планируется.

## Проверка сохранённых экспортов в локальной изоляции

Каталог source: `shop.zip`, `platform.json`, `korzina-demo-media.json`, `korzina-demo-media-public.json` и исходные байты медиа в `<bucket>/<исходный key>`. Извлечённые значения и метаданные не печатаются.

```sh
python3 scripts/demo-presentation/restore-drill.py /private/saved-backup /private/new-isolated-drill
```

Проверяются точный SHA сохранённого ZIP, CRC, SQLite+WAL, все таблицы и FK, адресные строки реестра на текущей схеме, 27 объектов и метаданные. Этот drill не вызывает Cloudflare и не заменяет проверку native recovery в `RestoreShop/RESTORE_*`.

## Применение после устранения блокеров передачи

Сначала отдельно подтвердить текущие `APP_ENV`, bindings и версию Worker; обновить инвентаризацию. Нужны обычные seller- и admin-сессии в том же локальном storageState. Значения сессий не передавать в чат. Native backup run должен относиться к нужному магазину и текущей схеме. Сохранённый ручной `shop.zip` не принимается за native manifest.

```sh
node --use-env-proxy scripts/demo-presentation/import.mjs \
  --assets /private/demo-assets --journal /private/demo-import.json \
  --session /private/demo-session.json \
  --apply --recovery-run 'korzina-prod/v1/runs/<native-run>.json'
```

Один запуск сначала вызывает **только `/prepare`** для изолированной проверки копии, затем проверяет отсутствие адресатов рабочих уведомлений и активных рассылок; при блокере не начинает импорт. `/recovery/.../apply` не вызывается. Уведомления/рассылки нельзя просто снова включить после накопления очередей — нужна их адресная штатная сверка. Бот, роли и личные сессии не сбрасываются.

Затем инструмент загружает нужные PNG через обычный медиапайплайн, создаёт категории/товары/подборки/баннеры, скрывает старое, публикует акции и программу 5%, создаёт три синтетических гостевых заказа и проводит их через получение с учебным долгом, публикует 36 отзывов и 4 ответа. Деньги не принимаются, сообщений не отправляется. Реальные или вымышленные Telegram ID инструмент не создаёт. Невыполненные «О магазине»/настройки/Telegram-примеры и браузерная приёмка **не входят в успешное завершение этой части**; они явно перечислены в выводе и передаче.

До отправки каждой мутации точные запрос и ключ сохраняются на диск (`fsync` + rename), после ответа — результат. При сетевом обрыве повторить ту же команду с тем же журналом и аккаунтом: исходный запрос не пересобирается из новой ревизии. Серверные ревизии и idempotency остаются включены. Ответ `429` повторяется с `Retry-After`, редиректы с сессией не выполняются. Неопределённая команда старше 23 часов требует сверки результата; новый ключ автоматически не выдаётся. При погибшем процессе проверить его завершение и затем убрать только `<journal>.lock`, сохранив сам журнал. Не запускать параллельно.
