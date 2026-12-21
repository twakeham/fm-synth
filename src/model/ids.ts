const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/** Short random id with a readable prefix, e.g. `operator-k3j9x2ab`. */
export function createId(prefix: string, length = 8): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (const byte of bytes) suffix += ALPHABET[byte % ALPHABET.length];
  return `${prefix}-${suffix}`;
}
