declare module "marc8" {
  function decodeMarc8(input: string, options?: { normalization?: "NFC" | "NFD" | "NFKC" | "NFKD" | false }): string;
  export = decodeMarc8;
}
