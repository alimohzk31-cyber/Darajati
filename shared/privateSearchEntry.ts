// Private entry candidates never go to the public search endpoint.
export function isReservedSearchText(value: string) {
  return /^[A-Za-z0-9_]+\$+$/.test(value.trim());
}
