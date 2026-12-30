import { expect, it } from "vitest";
import { cleanupPreviews } from "./preview-cleanup";

const now = Date.parse("2026-12-30T12:00:00Z");
const options = {
  repository: "owner/korzina",
  account: "a".repeat(32),
  githubToken: "test-gh",
  cloudflareToken: "test-cf",
  now,
};
const preview = (name: string, digit: string, created_on = "2026-12-01T00:00:00Z") => ({
  name,
  id: digit.repeat(32),
  created_on,
});

function backend(pages: ReturnType<typeof preview>[][], pulls: Record<string, string[]>, githubStatus = 200) {
  const removed: string[] = [];
  const request: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === "api.github.com") {
      const branch = url.searchParams.get("head")?.replace("owner:", "") ?? "";
      const states = (pulls[branch] ?? []).map((state) => ({ state }));
      return Response.json(states, { status: githubStatus });
    }
    if (init?.method === "DELETE") {
      removed.push(url.pathname.split("/").at(-1) ?? "");
      return Response.json({ success: true });
    }
    const result = pages[Number(url.searchParams.get("page")) - 1];
    return Response.json({ success: true, result, result_info: { total_pages: pages.length } });
  };
  return { request, removed };
}

it("удаляет превью закрытых PR и старых веток без PR, остальные оставляет", async () => {
  const { request, removed } = backend(
    [
      [preview("main", "1"), preview("task/closed", "2"), preview("task/open", "3")],
      [
        preview("task/reopened", "4"),
        preview("task/old-no-pr", "5"),
        preview("task/new-no-pr", "6", "2026-12-30T11:00:00Z"),
        preview("task/just-merged", "7", "2026-12-30T11:00:00Z"),
      ],
    ],
    {
      "task/closed": ["closed"],
      "task/open": ["open"],
      "task/reopened": ["closed", "open"],
      "task/just-merged": ["closed"],
    },
  );
  await expect(cleanupPreviews({ ...options, request })).resolves.toEqual({
    deleted: ["task/closed", "task/old-no-pr", "task/just-merged"],
    left: 4,
  });
  expect(removed).toEqual(["2", "5", "7"].map((digit) => digit.repeat(32)));
});

it("ничего не удаляет, если GitHub не ответил или нет токена", async () => {
  const { request, removed } = backend([[preview("task/closed", "2")]], {}, 500);
  await expect(cleanupPreviews({ ...options, request })).rejects.toThrow("GitHub: список PR вернул HTTP 500");
  await expect(cleanupPreviews({ ...options, cloudflareToken: "", request })).rejects.toThrow("Нужны токены");
  expect(removed).toEqual([]);
});
