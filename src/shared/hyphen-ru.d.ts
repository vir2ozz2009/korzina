declare module "hyphen/ru" {
  export function hyphenateSync(text: string, options?: { minWordLength?: number }): string;
}
