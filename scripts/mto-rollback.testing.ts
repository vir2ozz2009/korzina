import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

export const mtoPreviousSha = "fdf8f1ce3135f30b5f064640be71fdf6654f5931";
export const mtoCandidateSha = "a98d8a95dd5628ec70dadd3b9613667738b5e13a";
export const mtoMigration = "0059_made_to_order.sql";
export const mtoGit = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" });
export const oldMtoSource = (path: string) => mtoGit("show", `${mtoPreviousSha}:server/modules/${path}.ts`);
export function mtoFiles(sha: string, kind = "shop") {
  const directory = `server/${kind}/migrations/`;
  return Object.fromEntries(
    mtoGit("ls-tree", "-r", "--name-only", sha, directory)
      .trim()
      .split("\n")
      .filter((path) => path.endsWith(".sql"))
      .map((path) => [path.slice(directory.length), mtoGit("show", `${sha}:${path}`)]),
  );
}
export const mtoPrevious = mtoFiles(mtoPreviousSha);
export const mtoFilesNext = mtoFiles(mtoCandidateSha);
export function mtoRollbackFixture() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON; PRAGMA recursive_triggers=ON;");
  for (const sql of Object.values(mtoPrevious)) db.exec(sql);
  db.exec(`
    INSERT INTO settings VALUES('preserve-fixture','keep');
    INSERT INTO sessions VALUES('fixture-hash','guest:fixture','guest',9999999999999);
    INSERT INTO carts(customer,lines) VALUES('guest:fixture','[]');
    INSERT INTO media(id,owner,purpose,status,ready,bytes,mime,request_key,fingerprint,created_at)
      VALUES('photo','seller:fixture','product','attached',1,100,'image/webp','fixture','fixture',1);
    INSERT INTO categories(id,name) VALUES('category','Fixture');
    INSERT INTO products(id,name,category_id,visible,published) VALUES('product','Fixture','category',1,1);
    INSERT INTO variants(id,product_id,name,price_minor,stock,visible) VALUES('variant','product','Unit',10000,2,1);
    INSERT INTO product_photos VALUES('product',0,'photo');
    INSERT INTO orders(customer,created_at,status,payment_status,snapshot)
      VALUES('guest:fixture',100,'placed','unpaid','{"currency":"RUB","totalMinor":10000,"lines":[]}');
    INSERT INTO buyer_order_events(order_number,actor,event,created_at,details)
      VALUES(1,'fixture','chat.buyer',101,'{"text":"keep history"}');
  `);
  return db;
}

// Include generated columns as well as all named legacy columns in conservation checks.
export function mtoTableSnapshots(db: DatabaseSync) {
  const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
  return (
    db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as {
      name: string;
    }[]
  ).map(({ name }) => {
    const columns = (db.prepare(`PRAGMA table_xinfo(${quote(name)})`).all() as { name: string; hidden: number }[])
      .filter((c) => c.hidden !== 1) // FTS cursor handles are transient, not stored data.
      .map((c) => quote(c.name));
    const sql = `SELECT ${columns.join(",")} FROM ${quote(name)} ORDER BY ${columns.join(",")}`;
    return { sql, rows: db.prepare(sql).all() };
  });
}
