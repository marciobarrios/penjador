/** No 0 and O, nor 1, I and L: a code can be read aloud and typed without doubts. */
export const INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Eight random characters in two groups, like `K7QD-MX4P`: about 40 bits. */
export function newInviteCode(): string {
  // Bytes past the last full turn of the alphabet are thrown away, so every character is equally likely.
  const limit = 256 - (256 % INVITE_ALPHABET.length);
  let code = "";
  while (code.length < 8) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte < limit && code.length < 8) {
        code += INVITE_ALPHABET[byte % INVITE_ALPHABET.length];
      }
    }
  }
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
