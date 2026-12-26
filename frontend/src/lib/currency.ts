// Client-side base currency helper. Values are set from the bootstrap site payload.
let baseCode = "BDT";
let baseSymbol = "BDT";

export function setBaseCurrency(code?: string | null, symbol?: string | null): void {
  if (code) baseCode = code;
  if (symbol) baseSymbol = symbol;
}

export function baseCurrencyCode(): string {
  return baseCode;
}

export function baseCurrencySymbol(): string {
  return baseSymbol;
}
