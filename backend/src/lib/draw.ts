// SASTEK Event Draw (Çekiliş) Core Engine & Validation Utilities

export type TicketValidationResult =
  | { ok: true; original: string; normalized: string }
  | { ok: false; error: string };

export type NameValidationResult =
  | { ok: true; name: string }
  | { ok: false; error: string };

/**
 * Validates and normalizes a ticket number as a pure string (NEVER converts to Number).
 * Leading zeros are stripped for uniqueness comparison while preserving the original string
 * and full precision for arbitrarily long digit sequences (up to 32 digits).
 */
export function normalizeTicketNumber(raw: unknown): TicketValidationResult {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Bilet numarası metin formatında olmalıdır.' };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Bilet numarası zorunludur.' };
  }

  if (trimmed.length > 32) {
    return { ok: false, error: 'Bilet numarası en fazla 32 karakter olabilir.' };
  }

  if (!/^[0-9]+$/.test(trimmed)) {
    return { ok: false, error: 'Bilet numarası yalnızca rakamlardan oluşmalıdır.' };
  }

  if (/^0+$/.test(trimmed)) {
    return { ok: false, error: 'Geçerli bir bilet numarası giriniz.' };
  }

  const normalized = trimmed.replace(/^0+/, '');
  return {
    ok: true,
    original: trimmed,
    normalized,
  };
}

/**
 * Validates participant full name (Ad Soyad).
 * Requires at least first name and surname using valid Unicode letters.
 */
export function validateParticipantName(raw: unknown): NameValidationResult {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Ad ve soyad metin formatında olmalıdır.' };
  }

  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { ok: false, error: 'Ad ve soyad zorunludur.' };
  }

  if (cleaned.length < 3 || cleaned.length > 120) {
    return { ok: false, error: 'Ad ve soyad 3 ile 120 karakter arasında olmalıdır.' };
  }

  // Require at least two words (name + surname) with Unicode letters
  if (!/^[\p{L}\p{M}]+(?:[ .'-]+[\p{L}\p{M}]+)+$/u.test(cleaned)) {
    return { ok: false, error: 'Lütfen adınızı ve soyadınızı eksiksiz ve geçerli karakterlerle giriniz.' };
  }

  return { ok: true, name: cleaned };
}

/**
 * Selects a uniformly distributed random integer in [0, count - 1]
 * using Web Crypto CSPRNG (`crypto.getRandomValues`) and rejection sampling
 * so modulo bias is completely eliminated.
 */
export function secureRandomIndex(
  count: number,
  randomFill: (buf: Uint32Array) => Uint32Array = (buf) => crypto.getRandomValues(buf)
): number {
  if (!Number.isInteger(count) || count <= 0) {
    throw new RangeError('Participant count must be a positive integer');
  }
  if (count === 1) return 0;
  if (count > 0x100000000) {
    throw new RangeError('Participant count exceeds Uint32 range');
  }

  const UINT32_SPACE = 0x100000000; // 2^32 = 4,294,967,296
  const limit = UINT32_SPACE - (UINT32_SPACE % count);
  const buf = new Uint32Array(1);

  while (true) {
    randomFill(buf);
    const candidate = buf[0];
    if (candidate < limit) {
      return candidate % count;
    }
    // Reject candidate in [limit, 2^32 - 1] to guarantee zero modulo bias
  }
}

/**
 * Computes a deterministic SHA-256 hex fingerprint over the locked participant pool.
 */
export async function computePoolHash(
  entries: ReadonlyArray<{
    id: number;
    ticket_number_normalized: string;
    ticket_number_original: string;
  }>
): Promise<string> {
  const sorted = [...entries].sort((a, b) => a.id - b.id);
  const canonical =
    `v1|count=${sorted.length}|` +
    sorted.map((e) => `${e.id}:${e.ticket_number_normalized}:${e.ticket_number_original}`).join(';');

  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Builds the list of ticket numbers (NEVER names) to display on the visual wheel.
 * Always includes the winning ticket number. If the pool has more than `maxSlices` tickets,
 * selects a cryptographically fair sample of `maxSlices` tickets including the winner.
 */
export function buildWheelTicketList(
  allTicketsOriginal: ReadonlyArray<string>,
  winningTicketOriginal: string,
  maxSlices = 36,
  randomFill?: (buf: Uint32Array) => Uint32Array
): string[] {
  if (allTicketsOriginal.length <= maxSlices) {
    return [...allTicketsOriginal];
  }

  // Separate one instance of the winning ticket, sample (maxSlices - 1) others via Fisher-Yates
  const others: string[] = [];
  let winnerExtracted = false;
  for (const t of allTicketsOriginal) {
    if (!winnerExtracted && t === winningTicketOriginal) {
      winnerExtracted = true;
    } else {
      others.push(t);
    }
  }

  const targetOthers = Math.max(0, maxSlices - 1);
  for (let i = 0; i < targetOthers && i < others.length; i++) {
    const j = i + secureRandomIndex(others.length - i, randomFill);
    const tmp = others[i];
    others[i] = others[j];
    others[j] = tmp;
  }

  const selected = others.slice(0, targetOthers);
  // Insert winner at a random position in the wheel slice array
  const insertPos = secureRandomIndex(selected.length + 1, randomFill);
  selected.splice(insertPos, 0, winningTicketOriginal);
  return selected;
}

/**
 * Hashes client IP + optional discriminator so raw IPs are never persisted.
 */
export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Normalizes Turkish/Latin text for case-insensitive and accent-insensitive search.
 */
export function normalizeSearchText(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

// Lightweight in-isolate sliding window rate limiter for public entry submissions
const deviceBuckets = new Map<string, number[]>();
const ipBuckets = new Map<string, number[]>();

export function checkInMemoryRateLimit(
  ipKey: string,
  deviceKey: string,
  nowMs = Date.now(),
  windowMs = 60_000,
  maxPerDevice = 12,
  maxPerIp = 80
): boolean {
  // Periodic cleanup to keep memory bounded
  if (deviceBuckets.size > 2000) deviceBuckets.clear();
  if (ipBuckets.size > 2000) ipBuckets.clear();

  const cutoff = nowMs - windowMs;

  const devHits = (deviceBuckets.get(deviceKey) || []).filter((t) => t > cutoff);
  if (devHits.length >= maxPerDevice) {
    deviceBuckets.set(deviceKey, devHits);
    return false;
  }

  const ipHits = (ipBuckets.get(ipKey) || []).filter((t) => t > cutoff);
  if (ipHits.length >= maxPerIp) {
    ipBuckets.set(ipKey, ipHits);
    return false;
  }

  devHits.push(nowMs);
  ipHits.push(nowMs);
  deviceBuckets.set(deviceKey, devHits);
  ipBuckets.set(ipKey, ipHits);
  return true;
}

export function resetInMemoryRateLimits(): void {
  deviceBuckets.clear();
  ipBuckets.clear();
}
