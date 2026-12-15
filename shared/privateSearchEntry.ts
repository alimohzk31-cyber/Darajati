// Explicit private-entry formats never go to public search.
export function isBareAdminSearchPin(value: string) {
  return /^[A-Za-z]{7}$/.test(value.trim());
}

export function isReservedSearchText(value: string) {
  const candidate = value.trim();
  // Recovery credentials must stay out of public search even when they have no legacy suffix.
  return /^[A-Za-z]{7}[0-9]{2}$/.test(candidate) ||
    /^[A-Za-z0-9_-]+\$+$/.test(candidate) ||
    (candidate.length >= 24 &&
      candidate.length <= 128 &&
      /^[A-Za-z0-9_-]+$/.test(candidate)) ||
    (candidate.length >= 12 &&
      candidate.length <= 128 &&
      /^[A-Za-z0-9_-]*![A-Za-z0-9_-]*$/.test(candidate));
}
