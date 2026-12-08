/**
 * If a suggestion is raw JSON-LD (contains "@context" or "@type" and is not already
 * wrapped in a <script> tag), pretty-print it and wrap it in
 * <script type="application/ld+json">...</script> for easy copy-paste.
 */
export function wrapJsonLdIfNeeded(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return value;
  if (/<script\b/i.test(trimmed)) return value;

  if (
    (trimmed.startsWith("{") || trimmed.startsWith("[")) &&
    (trimmed.includes('"@context"') || trimmed.includes('"@type"'))
  ) {
    let body = trimmed;
    try {
      body = JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      // Keep original text if not strictly valid JSON
    }
    return `<script type="application/ld+json">\n${body}\n</script>`;
  }

  return value;
}
