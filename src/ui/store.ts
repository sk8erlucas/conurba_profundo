import { signal } from '@preact/signals';

export const screen = signal<'title' | 'playing' | 'paused' | 'end'>('title');
export const hint = signal('');
export const subtitle = signal('');
/** 0 = se ve todo, 1 = negro */
export const fade = signal(1);

let subTimer = 0;
/** Diego piensa en voz alta (subtítulo) */
export function say(text: string, ms = 2500) {
  subtitle.value = text;
  clearTimeout(subTimer);
  subTimer = window.setTimeout(() => (subtitle.value = ''), ms);
}
