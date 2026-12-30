import type { PhotoMetadata } from "../../src/shared/contracts/media.ts";

type Send = (request: Request) => Promise<Response>;
export type Photo = { bytes: Uint8Array<ArrayBuffer>; metadata?: PhotoMetadata };
export type ReadPhoto = (path: string) => Promise<Photo>;
type Options = { origin: string; key: string; send: Send; wait?: (ms: number) => Promise<unknown> };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const hex = async (bytes: Uint8Array<ArrayBuffer>) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

export class RequestError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Команды сборщика и продавца. Повтор после сбоя идёт с тем же Idempotency-Key, поэтому дублей не бывает. */
export function builderClient({ origin, key, send, wait = sleep }: Options) {
  let session: { slug: string; token: string } | undefined;

  async function call<T>(path: string, init: { method: string; headers: Record<string, string>; body?: BodyInit }) {
    for (let attempt = 1; ; attempt++) {
      const response = await send(new Request(`${origin}/api${path}`, init)).catch((error: unknown) => {
        if (attempt >= 6) throw error;
      });
      if (response?.ok) return response.json() as Promise<T>;
      const retry = !response || response.status === 429 || response.status >= 500;
      if (!retry || attempt >= 6) {
        const body = (await response?.json().catch(() => undefined)) as
          | { error?: { code?: string; message?: string; details?: unknown } }
          | undefined;
        const details = body?.error?.details ? ` ${JSON.stringify(body.error.details)}` : "";
        throw new RequestError(
          response?.status ?? 0,
          body?.error?.code ?? "NETWORK",
          `${init.method} ${path.split("?")[0]}: ${body?.error?.message ?? "нет ответа"}${details}`,
        );
      }
      await wait(Number(response?.headers.get("Retry-After") ?? 0) * 1000 || attempt * 2000);
    }
  }
  const json = (method: string, body: unknown, headers: Record<string, string>, command: string) => ({
    method,
    headers: { ...headers, "Content-Type": "application/json", "Idempotency-Key": command },
    body: JSON.stringify(body),
  });
  const builder = { "x-korzina-builder-key": key };
  const seller = () => {
    if (!session) throw new Error("Сессия сборщика не открыта");
    return { headers: { Authorization: `Bearer ${session.token}` }, store: `store=${session.slug}` };
  };

  return {
    draft: <T>(slug: string) => call<T>(`/platform/builder/shops/${slug}`, { method: "GET", headers: builder }),
    async create(input: { name: string; slug: string; country: string }) {
      const command = `builder-draft-${await hex(new TextEncoder().encode(JSON.stringify(input)))}`;
      return call<{ id: string }>("/platform/builder/shops", json("POST", input, builder, command));
    },
    launch: (slug: string, revision: string) =>
      call<{ status: string }>(
        `/platform/builder/shops/${slug}/open`,
        json("POST", { revision }, builder, crypto.randomUUID()),
      ),
    async open(slug: string) {
      const input = json("POST", { slug }, builder, crypto.randomUUID());
      session = { slug, token: (await call<{ token: string }>("/platform/builder/session", input)).token };
    },
    get<T>(path: string) {
      const { headers, store } = seller();
      return call<T>(`/seller/${path}${path.includes("?") ? "&" : "?"}${store}`, { method: "GET", headers });
    },
    save<T>(method: "POST" | "PUT", path: string, body: unknown) {
      const { headers, store } = seller();
      return call<T>(`/seller/${path}?${store}`, json(method, body, headers, crypto.randomUUID()));
    },
    async upload(purpose: "product" | "logo", { bytes, metadata }: Photo) {
      const { headers, store } = seller();
      // Ключ по содержимому: повторный запуск получает прежний файл, а не копию.
      const details = metadata ? JSON.stringify(metadata) : "";
      const command = `builder-${purpose}-${await hex(new TextEncoder().encode((await hex(bytes)) + details))}`;
      const path = `/media/upload?as=seller&purpose=${purpose}&${store}`;
      const init = {
        method: "POST",
        headers: { ...headers, "Idempotency-Key": command, ...(details && { "X-Photo-Metadata": details }) },
        body: bytes,
      };
      return (await call<{ id: string }>(path, init)).id;
    },
  };
}
export type BuilderClient = ReturnType<typeof builderClient>;
