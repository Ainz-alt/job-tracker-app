import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'info' | 'error';

export interface Toast {
  id: number;
  text: string;
  kind: ToastKind;
}

/** How long a toast stays up. Errors stay until closed, so they can't be missed. */
const DURATION_MS: Record<ToastKind, number | null> = { success: 3500, info: 5000, error: null };
const MAX_TOASTS = 4;

/** Small pop-up messages in the corner confirming what just happened. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private nextId = 1;

  show(text: string, kind: ToastKind = 'success') {
    const id = this.nextId++;
    this.toasts.update((list) => [...list, { id, text, kind }].slice(-MAX_TOASTS));
    const ms = DURATION_MS[kind];
    if (ms) setTimeout(() => this.dismiss(id), ms);
  }

  error(text: string) {
    this.show(text, 'error');
  }

  dismiss(id: number) {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}
