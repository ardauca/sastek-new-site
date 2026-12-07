/**
 * Validates and sanitizes a URL for safe use in HTML `href` attributes.
 * Allows ONLY:
 * - http:// and https:// URLs
 * - mailto: and tel: URIs
 * - Single-slash relative paths (/path) — explicitly BLOCKS protocol-relative `//evil.example` and `/\evil.example`
 * Blocks javascript:, data:, vbscript:, file:, blob:, and control-character obfuscation.
 */
export function safeHref(raw: unknown): string {
  if (typeof raw !== 'string') return '#';
  // Strip ASCII control characters and whitespace tricks (e.g. " java\nscript:")
  const trimmed = raw.trim();
  if (!trimmed) return '#';
  const normalized = trimmed.replace(/[\u0000-\u001F\u007F]+/g, '');
  if (!normalized) return '#';

  // Block protocol-relative URLs (//evil.example) and backslash tricks (/\evil.example)
  if (normalized.startsWith('//') || normalized.startsWith('/\\') || normalized.startsWith('\\')) {
    return '#';
  }

  // Allow safe single-slash relative paths
  if (normalized.startsWith('/')) {
    return normalized;
  }

  // Explicitly allow only safe absolute schemes
  const lower = normalized.toLowerCase();
  if (
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('tel:')
  ) {
    return normalized;
  }

  return '#';
}
