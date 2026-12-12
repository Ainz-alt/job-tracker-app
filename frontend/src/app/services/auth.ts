import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { catchError, map, of, tap, throwError } from 'rxjs';
import { API_ROOT } from './application-api';

export interface Me {
  id: number;
  email: string;
  name: string | null;
  pictureUrl: string | null;
}

/** Where sign-in starts; Spring Security sends the browser on to Google. */
export const SIGN_IN_URL = '/oauth2/authorization/google';

/** A "Save job" link opened while signed out, kept until sign-in comes back. */
const PENDING_SAVE = 'jt.pendingSave';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);

  /** loading until /api/me answers; out on any 401. */
  readonly state = signal<'loading' | 'in' | 'out'>('loading');
  readonly me = signal<Me | null>(null);

  /** Asks the backend who is signed in. Emits true when someone is. */
  load() {
    return this.http.get<Me>(`${API_ROOT}/me`).pipe(
      tap((me) => {
        this.me.set(me);
        this.state.set('in');
      }),
      map(() => true),
      catchError((e: HttpErrorResponse) => {
        if (e.status !== 401) return throwError(() => e);
        return of(false); // the interceptor has already switched to the sign-in page
      }),
    );
  }

  signedOut() {
    if (this.state() === 'out') return;
    this.me.set(null);
    this.state.set('out');
    const search = window.location.search;
    if (new URLSearchParams(search).has('save')) sessionStorage.setItem(PENDING_SAVE, search);
  }

  signOut() {
    return this.http.post<void>(`${API_ROOT}/logout`, null).pipe(tap(() => this.signedOut()));
  }

  deleteAccount() {
    return this.http.delete<void>(`${API_ROOT}/me`).pipe(tap(() => this.signedOut()));
  }

  /** The bookmarklet's query string saved before sign-in, handed out once. */
  takePendingSave(): URLSearchParams | null {
    const saved = sessionStorage.getItem(PENDING_SAVE);
    sessionStorage.removeItem(PENDING_SAVE);
    return saved ? new URLSearchParams(saved) : null;
  }
}

/** Any 401 from our API means the session is gone: show the sign-in page. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  return next(req).pipe(
    catchError((e: unknown) => {
      if (e instanceof HttpErrorResponse && e.status === 401 && req.url.startsWith(API_ROOT)) auth.signedOut();
      return throwError(() => e);
    }),
  );
};
