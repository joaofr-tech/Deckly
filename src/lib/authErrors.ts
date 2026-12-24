import { isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js';

/** Says what happened and what to do next. */
export function explainAuthError(error: AuthError): string {
  if (!navigator.onLine) return "You're offline. Connect to the internet and try again.";
  if (isAuthRetryableFetchError(error)) {
    return "Can't reach the server right now. Your words are safe on this device. Try again in a few minutes.";
  }
  switch (error.code) {
    case 'invalid_credentials':
      return 'Wrong email or password.';
    case 'user_already_exists':
    case 'email_exists':
      return 'This email already has an account. Sign in instead.';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'This email address is not valid.';
    case 'email_address_not_authorized':
    case 'signup_disabled':
      return 'New accounts are closed for this email address.';
    case 'over_email_send_rate_limit':
      return 'Too many emails were sent. Wait a while and try again.';
    case 'over_request_rate_limit':
      return 'Too many attempts. Wait a few minutes and try again.';
    case 'same_password':
      return 'This is already your password. Choose a different one.';
    default:
      return error.message;
  }
}
