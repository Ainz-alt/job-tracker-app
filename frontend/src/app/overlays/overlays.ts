import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { ConfirmService } from '../services/confirm';
import { ToastService } from '../services/toast';

/** Toasts in the corner and the confirm dialog, shown above everything else. */
@Component({
  selector: 'app-overlays',
  templateUrl: './overlays.html',
  styleUrl: './overlays.scss',
})
export class Overlays {
  readonly toast = inject(ToastService);
  readonly confirm = inject(ConfirmService);

  private dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private confirmButton = viewChild<ElementRef<HTMLButtonElement>>('confirmButton');
  private cancelButton = viewChild<ElementRef<HTMLButtonElement>>('cancelButton');

  constructor() {
    // A native modal <dialog>: focus stays inside it and Escape fires "cancel".
    effect(() => {
      const p = this.confirm.pending();
      const el = this.dialog()?.nativeElement;
      if (!el) return;
      if (p && !el.open) {
        if (typeof el.showModal === 'function') el.showModal();
        else el.setAttribute('open', '');
        // Destructive: start on Cancel, so a stray Enter doesn't delete anything.
        (p.danger ? this.cancelButton() : this.confirmButton())?.nativeElement.focus();
      } else if (!p && el.open) {
        if (typeof el.close === 'function') el.close();
        else el.removeAttribute('open');
      }
    });
  }

  onCancel(event: Event) {
    event.preventDefault(); // we close it ourselves, via the signal
    this.confirm.answer(false);
  }

  /** Clicks on the dimmed area outside the box land on the <dialog> itself. */
  onBackdrop(event: MouseEvent) {
    if (event.target === this.dialog()?.nativeElement) this.confirm.answer(false);
  }
}
