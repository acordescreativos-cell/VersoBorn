export const SUPER_ADMIN_EMAIL = 'acordescreativos@gmail.com';
export const ADMIN_HASH_ROUTE = '#acceso-privado';

/**
 * Client-side UI gating helper only.
 * Real authorization is enforced server-side in Firestore Security Rules via
 * request.auth.token.email_verified == true && request.auth.token.email == 'acordescreativos@gmail.com'.
 */
export function isSuperAdminEmail(email?: string | null, emailVerified?: boolean): boolean {
  if (!email) return false;
  return Boolean(emailVerified) && email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}
