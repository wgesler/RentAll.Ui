import { HttpContext, HttpContextToken } from '@angular/common/http';

/** Background requests (e.g. sidebar badges) should not show global error toasts on failure. */
export const SUPPRESS_GLOBAL_ERROR_TOAST = new HttpContextToken<boolean>(() => false);

/** Upload requests (e.g. property photos) should not force logout on transport/auth errors. */
export const SUPPRESS_AUTH_LOGOUT_ON_ERROR = new HttpContextToken<boolean>(() => false);

/** Data the app loads by itself at login. The user did not ask for it, so a failure is retried and never shown. */
export const STARTUP_REQUEST = new HttpContextToken<boolean>(() => false);

export function startupRequest(): HttpContext {
  return new HttpContext().set(STARTUP_REQUEST, true);
}
