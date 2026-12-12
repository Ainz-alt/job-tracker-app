import { Component, ElementRef, effect, input, output, viewChild } from '@angular/core';
import { SHORTCUTS } from '../shortcuts';

/** "?" pop-up listing the keyboard shortcuts. */
@Component({
  selector: 'app-shortcuts-help',
  templateUrl: './shortcuts-help.html',
  styleUrl: './shortcuts-help.scss',
})
export class ShortcutsHelp {
  open = input(false);
  closed = output<void>();

  readonly shortcuts = SHORTCUTS;
  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const el = this.dialog().nativeElement;
      if (this.open() && !el.open) {
        if (typeof el.showModal === 'function') el.showModal();
        else el.setAttribute('open', '');
      } else if (!this.open() && el.open) {
        if (typeof el.close === 'function') el.close();
        else el.removeAttribute('open');
      }
    });
  }

  onCancel(event: Event) {
    event.preventDefault();
    this.closed.emit();
  }

  onBackdrop(event: MouseEvent) {
    if (event.target === this.dialog().nativeElement) this.closed.emit();
  }
}
