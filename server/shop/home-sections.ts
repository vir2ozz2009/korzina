import { homeSections } from "../../src/shared/contracts/home-sections";

export function readHomeSections(storage: DurableObjectStorage) {
  const row = storage.sql.exec<{ value: string }>("SELECT value FROM settings WHERE key='home_sections'").toArray()[0];
  return row ? homeSections.parse(JSON.parse(row.value)) : { categories: true, collections: true };
}
