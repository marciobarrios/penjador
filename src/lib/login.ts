/** Signing in, and then back to where the person was. */
export const loginHref = (next: string) => `/login?next=${encodeURIComponent(next)}`;
