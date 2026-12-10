export function normalizeHost(hostOrDomain: string): string {
  return hostOrDomain
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./i, "")
    .toLowerCase();
}

export function isSameSiteDomain(
  targetUrl: string,
  projectDomain: string
): boolean {
  try {
    const parsed = new URL(targetUrl.trim());
    return normalizeHost(parsed.hostname) === normalizeHost(projectDomain);
  } catch {
    return false;
  }
}
