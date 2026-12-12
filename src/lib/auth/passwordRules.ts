/**
 * Password rules for a new password (owner 2026-12-12): at least 8 characters with an uppercase letter, a lowercase
 * letter, a number and a symbol. Checked on email sign-up and on a password reset; logging in with an older, shorter
 * password still works. The apps show the same list and tick it off while typing (LoginSheet passwordRules).
 */
export const PASSWORD_MIN_LENGTH = 8

export function passwordMeetsRules(password: string): boolean {
  return (
    password.length >= PASSWORD_MIN_LENGTH &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9\s]/.test(password)
  )
}
