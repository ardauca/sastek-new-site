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

/**
 * Validates an external http(s) URL strictly for outbound links (sponsors, websites).
 * Returns '#' for relative paths, non-http(s) schemes, or obfuscated/protocol-relative URLs.
 */
export function safeExternalHref(raw: unknown): string {
  const checked = safeHref(raw);
  const lower = checked.toLowerCase();
  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    return checked;
  }
  return '#';
}

/**
 * Serializes data to JSON while escaping HTML/script-breakout characters so it can
 * be safely embedded inside inline <script> tags.
 */
export function safeJsonForScript(data: unknown): string {
  const json = JSON.stringify(data) ?? 'null';
  return json.replace(/[<>&\u2028\u2029]/g, (ch) => {
    switch (ch) {
      case '<': return '\\u003c';
      case '>': return '\\u003e';
      case '&': return '\\u0026';
      case '\u2028': return '\\u2028';
      case '\u2029': return '\\u2029';
      default: return ch;
    }
  });
}
