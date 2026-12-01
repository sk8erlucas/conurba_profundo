import { signal } from '@preact/signals';

export const screen = signal<'title' | 'playing' | 'paused' | 'end'>('title');
export const hint = signal('');
/** la mira apunta a algo que se puede usar: click o mantener apretado (cambia a una manito) */
export const hintAction = signal<'click' | 'hold' | null>(null);
/** con el celular en la mano no se muestra la mira */
export const aiming = signal(true);
export const subtitle = signal<{ speaker?: string; text: string } | null>(null);
/** texto centrado sobre el negro (saltos de tiempo) */
export const card = signal<string | null>(null);
/** barra de progreso de una acción que se mantiene apretada (null = no hay) */
export const progress = signal<number | null>(null);
/** 0 = se ve todo, 1 = negro */
export const fade = signal(1);

let subTimer = 0;
/** Diego piensa en voz alta (subtítulo) */
export function say(text: string, ms = 2500, speaker?: string) {
  subtitle.value = { text, speaker };
  clearTimeout(subTimer);
  subTimer = window.setTimeout(() => (subtitle.value = null), ms);
}
