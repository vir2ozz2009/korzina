"""Fixed-target, read-only L1 catalog probe. Never put the token in output or arguments."""
import concurrent.futures
import json
import threading
import time
import urllib.error
import urllib.request

ORIGIN = "https://korzina-l1-20261129-c.vir2ozz2009.workers.dev"
TOKEN_FILE = "/tmp/korzina-l1-c-token"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def percentile(values, p):
    return round(sorted(values)[max(0, (len(values) * p + 99) // 100 - 1)], 2) if values else None


def main():
    token = open(TOKEN_FILE, encoding="utf-8").read().strip()
    if len(token) != 64:
        raise SystemExit("Missing training token")

    def get(shop, barrier=None):
        req = urllib.request.Request(
            ORIGIN + "/catalog?shop=" + shop,
            headers={"Authorization": "Bearer " + token, "User-Agent": "Korzina-L1-Training/1.0"},
        )
        if barrier:
            barrier.wait(timeout=30)
        start = time.perf_counter()
        try:
            with urllib.request.build_opener(NoRedirect).open(req, timeout=45) as response:
                body = json.load(response)
                metric = json.loads(response.headers.get("x-korzina-sql", "null"))
                return {"shop": shop, "status": response.status, "ms": (time.perf_counter() - start) * 1000,
                        "items": len(body.get("items", [])), "metric": metric}
        except Exception as error:
            return {"shop": shop, "status": getattr(error, "code", 0), "ms": (time.perf_counter() - start) * 1000,
                    "error": type(error).__name__}

    warm = [get("a"), get("b")]
    if any(x.get("status") != 200 or x.get("items") != 1 for x in warm):
        print(json.dumps({"stage": "warmup", "results": warm}, ensure_ascii=False))
        raise SystemExit(1)
    quiet = [get("b") for _ in range(20)]
    barrier = threading.Barrier(100)
    with concurrent.futures.ThreadPoolExecutor(max_workers=100) as pool:
        futures = [pool.submit(get, "a" if i < 50 else "b", barrier) for i in range(100)]
        busy = [future.result() for future in futures]

    def summary(rows):
        good = [x for x in rows if x.get("status") == 200 and x.get("items") == 1 and isinstance(x.get("metric"), dict)]
        metrics = [x["metric"] for x in good]
        return {"requests": len(rows), "success": len(good), "errors": len(rows) - len(good),
                "status_counts": {str(s): sum(x.get("status") == s for x in rows) for s in sorted({x.get("status") for x in rows})},
                "p50_ms": percentile([x["ms"] for x in good], 50), "p95_ms": percentile([x["ms"] for x in good], 95),
                "sql": sorted({m["sql"] for m in metrics}), "rows_read": sorted({m["rowsRead"] for m in metrics}),
                "rows_written": sorted({m["rowsWritten"] for m in metrics}),
                "handler_p95_ms": percentile([m["handlerMs"] for m in metrics], 95)}

    result = {"quiet_b": summary(quiet), "parallel_a": summary([x for x in busy if x["shop"] == "a"]),
              "parallel_b": summary([x for x in busy if x["shop"] == "b"])}
    print(json.dumps(result, ensure_ascii=False))
    if any(x["errors"] for x in result.values()):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
