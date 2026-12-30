import { pathToFileURL } from "node:url";

type Preview = { id: string; name: string; created_on: string };
type CloudflareResult<T> = { success: boolean; result: T; result_info?: { total_pages?: number } };
const day = 24 * 60 * 60 * 1000;

/** Удаляет превью веток без открытого PR. Ветку, у которой PR ещё не было, не трогает сутки. */
export async function cleanupPreviews({
  repository,
  account,
  githubToken,
  cloudflareToken,
  request = fetch,
  now = Date.now(),
}: {
  repository: string;
  account: string;
  githubToken: string;
  cloudflareToken: string;
  request?: typeof fetch;
  now?: number;
}) {
  if (!githubToken || !cloudflareToken || !/^[a-f0-9]{32}$/u.test(account))
    throw new Error("Нужны токены GitHub и CLOUDFLARE_PREVIEW_CLEANUP_TOKEN и идентификатор аккаунта Cloudflare");
  const url = `https://api.cloudflare.com/client/v4/accounts/${account}/workers/workers/korzina-demo/previews`;
  const call = (path: string, method = "GET") =>
    request(`${url}${path}`, {
      method,
      headers: { Authorization: `Bearer ${cloudflareToken}` },
      signal: AbortSignal.timeout(15_000),
    });

  // Сначала весь список: удаление по ходу чтения сдвигает страницы.
  const previews: Preview[] = [];
  for (let page = 1; ; page++) {
    const response = await call(`?page=${page}&per_page=100`);
    if (!response.ok) throw new Error(`Cloudflare: список превью вернул HTTP ${response.status}`);
    const result = (await response.json()) as CloudflareResult<Preview[]>;
    if (!result.success) throw new Error("Cloudflare не вернул список превью");
    previews.push(...result.result);
    if (page >= (result.result_info?.total_pages ?? 1)) break;
  }

  const deleted: string[] = [];
  for (const { id, name, created_on } of previews) {
    if (name === "main") continue;
    if (!/^[a-f0-9]{32}$/u.test(id)) throw new Error("Cloudflare вернул неверный ID превью");
    const head = encodeURIComponent(`${repository.split("/")[0]}:${name}`);
    const response = await request(
      `https://api.github.com/repos/${repository}/pulls?state=all&per_page=100&head=${head}`,
      {
        headers: { Authorization: `Bearer ${githubToken}`, Accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!response.ok) throw new Error(`GitHub: список PR вернул HTTP ${response.status}`);
    const pulls = (await response.json()) as { state: string }[];
    if (pulls.some(({ state }) => state === "open")) continue;
    if (!pulls.length && !(now - Date.parse(created_on) > day)) continue;
    const removal = await call(`/${id}`, "DELETE");
    if (removal.status === 404) continue;
    if (!removal.ok || !((await removal.json()) as CloudflareResult<unknown>).success)
      throw new Error(`Cloudflare: удаление превью вернуло HTTP ${removal.status}`);
    deleted.push(name);
  }
  return { deleted, left: previews.length - deleted.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_REPOSITORY, GITHUB_TOKEN, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN } = process.env;
  if (!GITHUB_REPOSITORY) throw new Error("Нужен контекст GitHub Actions");
  const { deleted, left } = await cleanupPreviews({
    repository: GITHUB_REPOSITORY,
    account: CLOUDFLARE_ACCOUNT_ID ?? "",
    githubToken: GITHUB_TOKEN ?? "",
    cloudflareToken: CLOUDFLARE_API_TOKEN ?? "",
  });
  for (const name of deleted) console.log(`Удалено: ${name}`);
  console.log(`Удалено превью: ${deleted.length}, осталось: ${left}`);
}
