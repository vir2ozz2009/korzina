import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { HomeSections } from "../../../../shared/contracts/home-sections";
import { HomeRailToggle } from "./HomeRailToggle";

vi.mock("../../api", () => ({ sellerSessionHeaders: () => ({}) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function show(section: keyof HomeSections) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  render(
    <QueryClientProvider client={client}>
      <HomeRailToggle store="training" section={section} />
    </QueryClientProvider>,
  );
  return screen.getByRole("switch") as HTMLInputElement;
}

it.each(["categories", "collections"] as const)(
  "CAT-D01: Повторить сохраняет неудачное изменение %s",
  async (section) => {
    let data = { sections: { categories: true, collections: true }, revision: 4 };
    const posts: RequestInit[] = [];
    let finish: (() => void) | undefined;
    vi.stubGlobal("fetch", async (_url: URL, init: RequestInit) => {
      if (init.method === "POST") {
        posts.push(init);
        if (posts.length === 1) throw new TypeError("Offline");
        await new Promise<void>((resolve) => {
          finish = resolve;
        });
        data = { sections: JSON.parse(String(init.body)).sections, revision: 5 };
      }
      return Response.json(data);
    });
    const toggle = show(section);
    await waitFor(() => expect(toggle.disabled).toBe(false));
    fireEvent.click(toggle);
    await screen.findByRole("alert");
    expect(toggle.checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Повторить" }));
    await waitFor(() => expect(posts).toHaveLength(2));
    expect(toggle.disabled).toBe(true);
    expect(JSON.parse(String(posts[1].body))).toEqual({
      sections: { categories: true, collections: true, [section]: false },
      expectedRevision: 4,
    });
    expect(new Headers(posts[1].headers).get("Idempotency-Key")).toBe(
      new Headers(posts[0].headers).get("Idempotency-Key"),
    );
    finish?.();
    await waitFor(() => expect(toggle.checked).toBe(false));
    await waitFor(() => expect(toggle.disabled).toBe(false));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "Повторить" })).toBeNull();
  },
);

it("после ошибки загрузки Повторить только перечитывает настройки", async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("Offline"))
    .mockResolvedValue(Response.json({ sections: { categories: false, collections: true }, revision: 7 }));
  vi.stubGlobal("fetch", fetch);
  const toggle = show("categories");
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Повторить" }));
  await waitFor(() => expect(toggle.disabled).toBe(false));
  expect(toggle.checked).toBe(false);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(fetch.mock.calls).toHaveLength(2);
  expect(fetch.mock.calls.every(([, init]) => init.method !== "POST")).toBe(true);
});
