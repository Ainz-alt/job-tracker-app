import { Component, ElementRef, inject, signal } from '@angular/core';
import { AuthService } from '../services/auth';
import { ConfirmService } from '../services/confirm';
import { ToastService } from '../services/toast';

/** Avatar in the header: who is signed in, sign out, delete the account. */
@Component({
  selector: 'app-account-menu',
  templateUrl: './account-menu.html',
  styleUrl: './account-menu.scss',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'open.set(false)',
  },
})
export class AccountMenu {
  private auth = inject(AuthService);
  private confirm = inject(ConfirmService);
  private toast = inject(ToastService);
  private host = inject(ElementRef<HTMLElement>);

  readonly me = this.auth.me;
  readonly open = signal(false);
  readonly busy = signal(false);

  initial() {
    const me = this.me();
    return (me?.name || me?.email || '?').trim().charAt(0).toUpperCase();
  }

  onDocumentClick(e: MouseEvent) {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.open.set(false);
  }

  signOut() {
    this.open.set(false);
    this.busy.set(true);
    this.auth.signOut().subscribe({
      next: () => this.busy.set(false),
      error: () => {
        this.busy.set(false);
        this.toast.error('Could not sign out. Please try again.');
      },
    });
  }

  async deleteAccount() {
    this.open.set(false);
    const ok = await this.confirm.ask({
      title: 'Delete your account?',
      message: 'All your jobs, their history, email matches and your Gmail connection will be removed for good. '
        + 'Export a CSV first if you want a copy.',
      confirmLabel: 'Delete my account',
      danger: true,
    });
    if (!ok) return;
    this.busy.set(true);
    this.auth.deleteAccount().subscribe({
      next: () => this.busy.set(false),
      error: () => {
        this.busy.set(false);
        this.toast.error('Could not delete the account. Nothing was removed.');
      },
    });
  }
}
