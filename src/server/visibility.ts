import "server-only";

/** Profiles anyone may see, for queries that name the profiles table `alias`. */
export const publicProfile = (alias: string) => `(${alias}.visibility = 'public' and ${alias}.suspended_at is null)`;

/**
 * Shirts anyone may see, for queries that name the tables `s` (shirts) and `p` (owner). Places that show what
 * other people have use this one, so that nobody's private shirts turn up there, not even their own.
 */
export const PUBLIC_SHIRT = `(s.visibility = 'public' and ${publicProfile("p")})`;
