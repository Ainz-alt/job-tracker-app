import { DatePipe } from '@angular/common';
import { Component, ElementRef, computed, effect, input, output, signal, viewChild } from '@angular/core';
import { ImportPreview, ImportRow } from '../csv';
import { statusLabel } from '../job-utils';

/** Shows what a CSV file will add before anything is saved. */
@Component({
  selector: 'app-import-dialog',
  imports: [DatePipe],
  templateUrl: './import-dialog.html',
  styleUrl: './import-dialog.scss',
})
export class ImportDialog {
  preview = input<ImportPreview | null>(null);
  fileName = input('');
  busy = input(false);

  confirmed = output<ImportRow[]>();
  closed = output<void>();

  readonly statusLabel = statusLabel;
  readonly SHOWN = 8;

  includeDuplicates = signal(false);
  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  duplicates = computed(() => this.preview()?.rows.filter((r) => r.duplicate).length ?? 0);
  toImport = computed(() =>
    (this.preview()?.rows ?? []).filter((r) => this.includeDuplicates() || !r.duplicate),
  );
  warnings = computed(() =>
    (this.preview()?.rows ?? []).flatMap((r) => r.warnings.map((w) => `Line ${r.line}: ${w}`)),
  );

  constructor() {
    effect(() => {
      const el = this.dialog().nativeElement;
      const show = !!this.preview();
      if (show && !el.open) {
        this.includeDuplicates.set(false);
        if (typeof el.showModal === 'function') el.showModal();
        else el.setAttribute('open', '');
      } else if (!show && el.open) {
        if (typeof el.close === 'function') el.close();
        else el.removeAttribute('open');
      }
    });
  }

  onCancel(event: Event) {
    event.preventDefault();
    if (!this.busy()) this.closed.emit();
  }
}
