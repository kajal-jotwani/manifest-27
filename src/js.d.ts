declare module '*/api/_lib/prompt.js' {
  export const CARDS: Record<string, string>;
  export const PAPERS: Record<string, string>;
  export const schema: () => object;
  export const system: () => string;
}
