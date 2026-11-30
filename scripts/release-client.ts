export class CloudflareHttpError extends Error {
  readonly status: number;
  constructor(status: number, context = "") {
    super(`Cloudflare API: HTTP ${status}${context ? ` (${context})` : ""}`);
    this.status = status;
  }
}
export class CloudflareReleaseClient {
  async zoneWrite(zone: string, path: string, method: "POST" | "DELETE", body?: unknown): Promise<unknown> {
    if (
      !/^[a-f0-9]{32}$/.test(zone) ||
      (method === "POST" && body === undefined) ||
      (method === "DELETE" && body !== undefined)
    )
      throw new Error("Неверная операция зоны");
    return this.call(`zones/${zone}/${path}`, body, false, method);
  }
  private readonly account: string;
  private readonly token: string;
  private readonly transport: typeof fetch;
  constructor(account: string, token: string, transport: typeof fetch = fetch) {
    this.account = account;
    this.token = token;
    this.transport = transport;
    if (!/^[a-f0-9]{32}$/.test(account) || !token) throw new Error("Нет полномочий Cloudflare для выпуска");
  }
  async request(path: string, body?: unknown): Promise<unknown> {
    return this.call(`accounts/${this.account}/${path}`, body, false);
  }
  async accountList(path: string): Promise<unknown> {
    return this.call(`accounts/${this.account}/${path}`, undefined, true);
  }
  async zoneList(zone: string, path: string): Promise<unknown> {
    if (!/^[a-f0-9]{32}$/.test(zone)) throw new Error("Неверная зона");
    return this.call(`zones/${zone}/${path}`, undefined, true);
  }
  private async call(path: string, body: unknown, complete: boolean, method?: "POST" | "DELETE"): Promise<unknown> {
    const requestMethod = method ?? (body === undefined ? "GET" : "POST");
    const response = await this.transport(`https://api.cloudflare.com/client/v4/${path}`, {
      method: requestMethod,
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      let codes: number[] = [];
      try {
        const failure = (await response.json()) as { errors?: Array<{ code?: unknown } | null> } | null;
        if (Array.isArray(failure?.errors))
          codes = failure.errors
            .flatMap((error) =>
              typeof error?.code === "number" && Number.isSafeInteger(error.code) ? [error.code] : [],
            )
            .slice(0, 8);
      } catch {
        // A non-JSON error response must not hide the original HTTP failure.
      }
      // API messages may echo credentials. Log only numeric codes and a path without query values.
      const safePath = path.split(/[?#]/, 1)[0].replaceAll(this.token, "[redacted]");
      const tokenFormat = this.token.startsWith("cfat_") ? "account-owned" : "unknown";
      throw new CloudflareHttpError(
        response.status,
        `${requestMethod} /${safePath}; codes=${codes.join(",") || "unavailable"}; token_format=${tokenFormat}`,
      );
    }
    const data = (await response.json()) as {
      success?: boolean;
      result?: unknown;
      result_info?: { total_pages?: number; total_count?: number };
    };
    if (data.success !== true || data.result === undefined) throw new Error("Cloudflare API не подтвердил операцию");
    if (
      complete &&
      (!Array.isArray(data.result) ||
        (data.result_info?.total_pages ?? 1) > 1 ||
        (data.result_info?.total_count !== undefined && data.result_info.total_count > data.result.length))
    )
      throw new Error("Неполная инвентаризация Cloudflare");
    return data.result;
  }
  async query(id: string, sql: string, params: string[] = []): Promise<unknown[]> {
    if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error("Неверный ID D1");
    const result = (await this.request(`d1/database/${id}/query`, { sql, params })) as Array<{
      success?: boolean;
      results?: unknown[];
    }>;
    if (
      !Array.isArray(result) ||
      result.length !== 1 ||
      result[0].success !== true ||
      !Array.isArray(result[0].results)
    )
      throw new Error("D1 не подтвердил запрос");
    return result[0].results;
  }
}
