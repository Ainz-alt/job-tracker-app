/** Single-key shortcuts. Ignored while typing, with modifier keys, or when a pop-up is open. */
export type ShortcutAction =
  | 'new' | 'search' | 'star' | 'edit' | 'view-tabs' | 'view-board' | 'view-stats' | 'help';

export const SHORTCUTS: { keys: string[]; action: ShortcutAction; label: string }[] = [
  { keys: ['n'], action: 'new', label: 'Add a new application' },
  { keys: ['/'], action: 'search', label: 'Search' },
  { keys: ['s'], action: 'star', label: 'Star or unstar the open job' },
  { keys: ['e'], action: 'edit', label: 'Edit the open job' },
  { keys: ['1'], action: 'view-tabs', label: 'Tabs view' },
  { keys: ['2'], action: 'view-board', label: 'Board view' },
  { keys: ['3'], action: 'view-stats', label: 'Stats view' },
  { keys: ['?'], action: 'help', label: 'Show these shortcuts' },
];

/** The shortcut a key press means, or null when it should be left alone. */
export function shortcutFor(e: KeyboardEvent): ShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented) return null;
  if (isTyping(e.target)) return null;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  return SHORTCUTS.find((s) => s.keys.includes(key))?.action ?? null;
}

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}
