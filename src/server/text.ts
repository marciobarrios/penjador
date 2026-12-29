import "server-only";

/** `normalize` from src/lib/normalize.ts, in SQL, for names stored as people wrote them. It keeps the punctuation. */
export const plain = (column: string) =>
  `replace(replace(replace(translate(
    lower(regexp_replace(normalize(${column}, NFD), '[\\u0300-\\u036f]', '', 'g')),
    'øØłŁđĐı', 'oollddi'), 'ß', 'ss'), 'æ', 'ae'), '&', ' and ')`;
