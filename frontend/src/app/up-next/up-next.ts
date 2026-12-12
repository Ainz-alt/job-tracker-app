import { DatePipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { JobApplication } from '../models/job-application';
import { AgendaItem } from '../job-utils';

const GROUPS: { id: AgendaItem['group']; label: string }[] = [
  { id: 'overdue', label: 'Overdue' },
  { id: 'today', label: 'Today' },
  { id: 'soon', label: 'Next 7 days' },
];

/** Interviews, other next steps and follow-up reminders that need attention soon. */
@Component({
  selector: 'app-up-next',
  imports: [DatePipe],
  templateUrl: './up-next.html',
  styleUrl: './up-next.scss',
})
export class UpNext {
  items = input.required<AgendaItem[]>();

  open = output<JobApplication>();
  done = output<AgendaItem>();

  groups = computed(() =>
    GROUPS.map((g) => ({ ...g, items: this.items().filter((i) => i.group === g.id) }))
      .filter((g) => g.items.length),
  );

  title(i: AgendaItem) {
    return i.kind === 'followup' ? 'Follow up' : i.app.nextStep || 'Next step';
  }
}
