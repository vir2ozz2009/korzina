import { mkdir, open, rename } from "node:fs/promises";
import { dirname } from "node:path";
import { assert, json, sha } from "./assets.mjs";

// Write-ahead journal: the exact request is persisted BEFORE it can reach the server.
// An ambiguous request older than server command retention is never blindly replayed.
export class Journal {
  constructor(path, data, persist) {
    this.path = path;
    this.data = data;
    this.persist = persist;
  }
  static async load(path, version, persist = true) {
    const data = await json(path).catch((e) => {
      if (e.code !== "ENOENT") throw e;
      return { version, commands: {}, media: {}, ids: {} };
    });
    assert(data.version === version, "Journal belongs to another data version; preserve it and reconcile first");
    return new Journal(path, data, persist);
  }
  async save() {
    assert(this.persist, "dry-run cannot write a journal");
    await mkdir(dirname(this.path), { recursive: true, mode: 0o700 });
    const temp = `${this.path}.tmp`;
    const handle = await open(temp, "w", 0o600);
    try {
      await handle.writeFile(JSON.stringify(this.data, null, 2));
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, this.path);
  }
  async command(label, path, body, api, binary = false) {
    let entry = this.data.commands[label];
    const hash = sha(binary ? body : JSON.stringify(body));
    if (entry) assert(entry.path === path && (!binary || entry.hash === hash), `Request changed: ${label}`);
    if (entry?.done) return entry.result;
    if (!entry) {
      const time = Date.now();
      entry = {
        path,
        hash,
        request: binary ? undefined : body,
        key: path.includes("reviews")
          ? `r143.${time}.${sha(label).slice(0, 32)}`
          : `dp.${sha(this.data.version + label).slice(0, 48)}`,
        time,
      };
      this.data.commands[label] = entry;
      await this.save();
    }
    assert(
      binary || Date.now() - entry.time < 23 * 3600_000,
      `Ambiguous expired command: ${label}; reconcile server result before continuing`,
    );
    const result = await api(path, binary ? body : entry.request, entry.key, binary);
    entry.done = true;
    entry.result = result;
    await this.save();
    return result;
  }
}
