// Navigation into customer flows may cross seller tab stacks. Keep the source in memory,
// not in a URL where a search query could expose a phone number.
const sources = new Map<string, { href: string; top: number }>();
export function rememberCustomerSource(path: string, href: string, top = window.scrollY) {
  sources.set(path, { href, top });
}
export function takeCustomerSource(path: string) {
  const source = sources.get(path);
  sources.delete(path);
  return source;
}
export function clearCustomerSources() {
  sources.clear();
}
