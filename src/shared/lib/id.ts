import * as Crypto from 'expo-crypto';

/**
 * Generates a locally unique, time-sortable UUIDv7-compatible identifier (`RNF-001` offline).
 * Falls back cleanly in Jest/Node environments when native `expo-crypto` is mocked or absent.
 */
export function generateId(prefix?: string): string {
  const nowHex = Date.now().toString(16).padStart(12, '0');
  let randomHex = '';
  try {
    const bytes = Crypto.getRandomBytes(10);
    randomHex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    randomHex = Array.from({ length: 20 }, () =>
      Math.floor(Math.random() * 16).toString(16),
    ).join('');
  }

  const uuid = `${nowHex.slice(0, 8)}-${nowHex.slice(8, 12)}-7${randomHex.slice(
    0,
    3,
  )}-${((parseInt(randomHex.slice(3, 5), 16) & 0x3f) | 0x80)
    .toString(16)
    .padStart(2, '0')}${randomHex.slice(5, 7)}-${randomHex.slice(7, 19)}`;

  return prefix ? `${prefix}_${uuid}` : uuid;
}
