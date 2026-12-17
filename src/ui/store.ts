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
/** Pista a pedido, separada de los diálogos. */
export const help = signal('');
/** 0 = se ve todo, 1 = negro */
export const fade = signal(1);

let subTime = 0;
let helpTime = 0;
export function showHelp(text: string) {
  help.value = text;
  helpTime = 6;
}
/** Diego piensa en voz alta (subtítulo) */
export function say(text: string, ms = 2500, speaker?: string) {
  subtitle.value = { text, speaker };
  subTime = ms / 1000;
}

/** El texto permanece visible mientras el juego está pausado. */
export function updateSubtitle(dt: number) {
  if (subtitle.value) {
    subTime -= dt;
    if (subTime <= 0) subtitle.value = null;
  }
  if (help.value) {
    helpTime -= dt;
    if (helpTime <= 0) help.value = '';
  }
}
