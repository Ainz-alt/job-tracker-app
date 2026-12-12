import { shortcutFor } from './shortcuts';

const key = (k: string, init: KeyboardEventInit = {}, target?: HTMLElement) => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  if (target) Object.defineProperty(e, 'target', { value: target });
  return e;
};

describe('shortcutFor', () => {
  it('maps single keys, ignoring case', () => {
    expect(shortcutFor(key('n'))).toBe('new');
    expect(shortcutFor(key('N', { shiftKey: true }))).toBe('new');
    expect(shortcutFor(key('/'))).toBe('search');
    expect(shortcutFor(key('3'))).toBe('view-stats');
    expect(shortcutFor(key('?', { shiftKey: true }))).toBe('help');
    expect(shortcutFor(key('x'))).toBeNull();
  });

  it('leaves browser shortcuts and typing alone', () => {
    expect(shortcutFor(key('n', { ctrlKey: true }))).toBeNull();
    expect(shortcutFor(key('s', { metaKey: true }))).toBeNull();
    expect(shortcutFor(key('n', {}, document.createElement('input')))).toBeNull();
    expect(shortcutFor(key('n', {}, document.createElement('textarea')))).toBeNull();
    expect(shortcutFor(key('n', {}, document.createElement('button')))).toBe('new');
  });
});
