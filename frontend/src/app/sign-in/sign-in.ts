import { Component } from '@angular/core';
import { SIGN_IN_URL } from '../services/auth';

/** Why Google sign-in came back without an account (?login=<code> from the backend). */
const LOGIN_ERRORS: Record<string, string> = {
  not_invited: 'This app is invite-only for now, and that Google account is not on the list.',
  unverified_email: 'Google has not verified the email on that account yet, so it can’t be used to sign in.',
  access_denied: 'Sign-in was cancelled.',
};

@Component({
  selector: 'app-sign-in',
  templateUrl: './sign-in.html',
  styleUrl: './sign-in.scss',
})
export class SignIn {
  readonly signInUrl = SIGN_IN_URL;
  readonly loginError = SignIn.readLoginError();

  private static readLoginError() {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('login');
    if (!code) return '';
    url.searchParams.delete('login');
    window.history.replaceState(null, '', url.pathname + url.search);
    return LOGIN_ERRORS[code] ?? 'Sign-in did not work. Please try again.';
  }
}
