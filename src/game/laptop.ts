import * as THREE from 'three';
import { MEMBER_COLORS } from './phone';

const W = 1024;
const H = 640;
const TASKBAR = 40;

interface Icon {
  id: 'age' | 'steam' | 'notas' | 'papelera';
  label: string;
  x: number;
  y: number;
}

const ICONS: Icon[] = [
  { id: 'age', label: 'Age of Empires II', x: 28, y: 24 },
  { id: 'steam', label: 'Steam', x: 28, y: 134 },
  { id: 'notas', label: 'notas 3ro B.xlsx', x: 28, y: 244 },
  { id: 'papelera', label: 'Papelera', x: 28, y: 354 },
];
/** arte oficial de Age of Empires II: DE (Game Content Usage Rules de Microsoft, ver CREDITS.md) */
const img = (name: string, onload: () => void) => {
  const i = new Image();
  i.onload = onload;
  i.src = `${import.meta.env.BASE_URL}aoe/${name}`;
  return i;
};

const ICON_W = 96;
const ICON_H = 96;

/**
 * La pantalla de la notebook de Diego (canvas como textura, como el celular).
 * Escritorio → chat de Steam con los pibes peleándose → el Age.
 * El mouse mueve el cursor; se redibuja solo cuando algo cambia.
 */
export class Laptop {
  canvas = document.createElement('canvas');
  texture: THREE.CanvasTexture;
  cursor = new THREE.Vector2(W * 0.55, H * 0.6);
  view: 'desktop' | 'loading' | 'age' = 'desktop';
  chat: { from: string; text: string }[] = [];
  typing: string | null = null;
  clock = '00:47';
  private g: CanvasRenderingContext2D;
  private dirty = true;
  private loadT = 0;
  private ageT = 0;
  private drawT = 0;
  private hover: Icon['id'] | null = null;
  /** ya se puede abrir el Age */
  ageEnabled = false;
  private art = {
    hero: img('hero.jpg', () => (this.dirty = true)),
    logo: img('logo.png', () => (this.dirty = true)),
    icon: img('icon.png', () => (this.dirty = true)),
  };
  private ok(i: HTMLImageElement) {
    return i.complete && i.naturalWidth > 0;
  }

  constructor() {
    this.canvas.width = W;
    this.canvas.height = H;
    this.g = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.draw();
  }

  moveCursor(dx: number, dy: number) {
    if (!dx && !dy) return;
    this.cursor.x = THREE.MathUtils.clamp(this.cursor.x + dx, 0, W - 1);
    this.cursor.y = THREE.MathUtils.clamp(this.cursor.y + dy, 0, H - 1);
    const h = this.iconAt(this.cursor.x, this.cursor.y)?.id ?? null;
    this.hover = h;
    this.dirty = true;
  }

  /** ¿el cursor está sobre el Age? */
  get overAge() {
    return this.view === 'desktop' && this.hover === 'age';
  }

  /** click: devuelve qué se tocó */
  click(): Icon['id'] | null {
    if (this.view !== 'desktop') return null;
    const ic = this.iconAt(this.cursor.x, this.cursor.y);
    if (!ic) return null;
    if (ic.id === 'age' && this.ageEnabled) {
      this.view = 'loading';
      this.loadT = 0;
      this.dirty = true;
    }
    return ic.id;
  }

  push(from: string, text: string) {
    this.chat.push({ from, text });
    this.typing = null;
    this.dirty = true;
  }

  setTyping(from: string | null) {
    this.typing = from;
    this.dirty = true;
  }

  update(dt: number) {
    if (this.view === 'loading') {
      this.loadT += dt;
      if (this.loadT > 2.6) {
        this.view = 'age';
        this.ageT = 0;
      }
      this.dirty = true;
    } else if (this.view === 'age') {
      this.ageT += dt;
      // el título brilla despacito: 12 cuadros por segundo alcanzan
      this.drawT -= dt;
      if (this.drawT <= 0) {
        this.drawT = 1 / 12;
        this.dirty = true;
      }
    }
    if (this.dirty) {
      this.dirty = false;
      this.draw();
    }
  }

  private iconAt(x: number, y: number) {
    return ICONS.find((ic) => x >= ic.x && x < ic.x + ICON_W && y >= ic.y && y < ic.y + ICON_H) ?? null;
  }

  // ------------------------------------------------------------ dibujo
  private draw() {
    const g = this.g;
    if (this.view === 'desktop') this.drawDesktop(g);
    else if (this.view === 'loading') this.drawLoading(g);
    else this.drawAge(g);
    if (this.view !== 'loading') this.drawCursor(g);
    this.texture.needsUpdate = true;
  }

  private drawDesktop(g: CanvasRenderingContext2D) {
    // fondo: cerros al atardecer (el de fábrica)
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0d1d3a');
    sky.addColorStop(0.6, '#2b3f6b');
    sky.addColorStop(1, '#c7865a');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#1a2440';
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 16) g.lineTo(x, H - 170 - Math.sin(x * 0.006) * 60 - Math.sin(x * 0.017 + 1) * 22);
    g.lineTo(W, H);
    g.fill();
    g.fillStyle = '#121a30';
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 16) g.lineTo(x, H - 90 - Math.sin(x * 0.009 + 2) * 40);
    g.lineTo(W, H);
    g.fill();

    for (const ic of ICONS) this.drawIcon(g, ic);
    this.drawSteam(g);

    // barra de tareas
    g.fillStyle = 'rgba(16,18,24,0.94)';
    g.fillRect(0, H - TASKBAR, W, TASKBAR);
    g.fillStyle = '#3d7bd9';
    g.fillRect(14, H - TASKBAR + 10, 20, 20);
    g.fillStyle = '#e8e8e8';
    g.font = '16px Segoe UI, Arial, sans-serif';
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    g.fillText(this.clock, W - 16, H - TASKBAR / 2);
    g.fillText('🔋 23%', W - 82, H - TASKBAR / 2);
    g.textAlign = 'left';
    // botón de Steam abierto
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(50, H - TASKBAR + 4, 150, TASKBAR - 8);
    g.fillStyle = '#ddd';
    g.fillText('Chat de amigos', 64, H - TASKBAR / 2);
  }

  private drawIcon(g: CanvasRenderingContext2D, ic: Icon) {
    const hov = this.hover === ic.id;
    if (hov) {
      g.fillStyle = 'rgba(160,200,255,0.25)';
      g.strokeStyle = 'rgba(180,215,255,0.6)';
      g.fillRect(ic.x, ic.y, ICON_W, ICON_H);
      g.strokeRect(ic.x + 0.5, ic.y + 0.5, ICON_W - 1, ICON_H - 1);
    }
    const cx = ic.x + ICON_W / 2;
    const top = ic.y + 8;
    if (ic.id === 'age' && this.ok(this.art.icon)) {
      g.imageSmoothingQuality = 'high';
      g.drawImage(this.art.icon, cx - 28, top, 56, 56);
    } else if (ic.id === 'steam') {
      g.fillStyle = '#1b2838';
      g.beginPath();
      g.arc(cx, top + 26, 26, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#c7d5e0';
      g.font = 'bold 26px Segoe UI, Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('💬', cx, top + 27);
    } else if (ic.id === 'notas') {
      g.fillStyle = '#1f7244';
      g.fillRect(cx - 20, top, 40, 50);
      g.fillStyle = '#fff';
      g.font = 'bold 22px Arial';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('X', cx, top + 26);
    } else {
      g.strokeStyle = '#d8dde6';
      g.lineWidth = 3;
      g.strokeRect(cx - 15, top + 10, 30, 40);
      g.beginPath();
      g.moveTo(cx - 20, top + 8);
      g.lineTo(cx + 20, top + 8);
      g.stroke();
    }
    g.font = '13px Segoe UI, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.fillStyle = 'rgba(0,0,0,0.7)';
    g.fillText(ic.label, cx + 1, top + 63);
    g.fillStyle = '#fff';
    g.fillText(ic.label, cx, top + 62);
    g.textAlign = 'left';
  }

  /** ventana de chat de grupo (estilo cliente de juegos, oscuro) */
  private drawSteam(g: CanvasRenderingContext2D) {
    const x = 300;
    const y = 20;
    const w = 700;
    const h = H - TASKBAR - 40;
    g.fillStyle = '#171a21';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#23262e';
    g.fillRect(x, y, w, 34);
    g.fillStyle = '#c6d4df';
    g.font = '15px Segoe UI, Arial, sans-serif';
    g.textBaseline = 'middle';
    g.fillText('Chat de amigos  ·  Age of empires lovers', x + 14, y + 17);
    g.fillStyle = '#8f98a0';
    g.textAlign = 'right';
    g.fillText('—  ☐  ✕', x + w - 12, y + 17);
    g.textAlign = 'left';

    // miembros conectados (a la derecha)
    const mx = x + w - 170;
    g.fillStyle = '#1e2229';
    g.fillRect(mx, y + 34, 170, h - 34);
    g.fillStyle = '#67707b';
    g.font = '12px Segoe UI, Arial, sans-serif';
    g.fillText('EN LÍNEA — 6', mx + 12, y + 54);
    const members = ['Luchex', 'santi_ago', 'Gripal', 'Paul_ok', 'Gasoil', 'the_teacher'];
    members.forEach((m, i) => {
      const yy = y + 80 + i * 34;
      g.fillStyle = MEMBER_COLORS[m] ?? '#8bc53f';
      g.fillRect(mx + 12, yy - 11, 22, 22);
      g.fillStyle = '#c6d4df';
      g.font = '14px Segoe UI, Arial, sans-serif';
      g.fillText(m, mx + 42, yy - 3);
      g.fillStyle = m === 'the_teacher' ? '#8bc53f' : '#57cbde';
      g.font = '11px Segoe UI, Arial, sans-serif';
      g.fillText(m === 'the_teacher' ? 'En línea' : 'En el lobby · AoE II', mx + 42, yy + 11);
    });

    // mensajes, de abajo hacia arriba
    const cw = w - 170 - 28;
    const lines: { from: string | null; text: string }[] = [];
    g.font = '16px Segoe UI, Arial, sans-serif';
    for (const m of this.chat) {
      lines.push({ from: m.from, text: '' });
      for (const l of this.wrap(g, m.text, cw - 10)) lines.push({ from: null, text: l });
    }
    const lh = 22;
    const bottom = y + h - 58;
    let yy = bottom - lines.length * lh;
    g.save();
    g.beginPath();
    g.rect(x, y + 34, w - 170, h - 90);
    g.clip();
    for (const l of lines) {
      if (l.from) {
        g.fillStyle = MEMBER_COLORS[l.from] ?? '#57cbde';
        g.font = 'bold 15px Segoe UI, Arial, sans-serif';
        g.fillText(l.from, x + 16, yy + 12);
      } else {
        g.fillStyle = '#dfe3e6';
        g.font = '16px Segoe UI, Arial, sans-serif';
        g.fillText(l.text, x + 24, yy + 10);
      }
      yy += lh;
    }
    g.restore();
    if (this.typing) {
      g.fillStyle = '#8f98a0';
      g.font = 'italic 13px Segoe UI, Arial, sans-serif';
      g.fillText(`${this.typing} está escribiendo…`, x + 16, bottom + 8);
    }
    // caja para escribir
    g.fillStyle = '#2a2e37';
    g.fillRect(x + 12, y + h - 42, w - 170 - 24, 30);
    g.fillStyle = '#5c6470';
    g.font = '14px Segoe UI, Arial, sans-serif';
    g.fillText('Escribí un mensaje…', x + 22, y + h - 27);
  }

  private wrap(g: CanvasRenderingContext2D, text: string, max: number) {
    const out: string[] = [];
    let cur = '';
    for (const w of text.split(' ')) {
      const t = cur ? cur + ' ' + w : w;
      if (g.measureText(t).width > max && cur) {
        out.push(cur);
        cur = w;
      } else cur = t;
    }
    if (cur) out.push(cur);
    return out;
  }

  private title(g: CanvasRenderingContext2D, y: number, glow: number, w = 420, x = W / 2) {
    if (this.ok(this.art.logo)) {
      const h = (w * 360) / 640;
      g.shadowColor = `rgba(255,190,80,${glow * 0.5})`;
      g.shadowBlur = glow * 24;
      g.drawImage(this.art.logo, x - w / 2, y - h / 2, w, h);
      g.shadowBlur = 0;
      return;
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 68px Georgia, "Times New Roman", serif';
    const gr = g.createLinearGradient(0, y - 40, 0, y + 40);
    gr.addColorStop(0, '#fff2b8');
    gr.addColorStop(0.5, '#e2b24a');
    gr.addColorStop(1, '#8a5a1c');
    g.shadowColor = `rgba(255,190,80,${0.35 + glow * 0.4})`;
    g.shadowBlur = 18 + glow * 14;
    g.fillStyle = gr;
    g.fillText('AGE OF EMPIRES II', W / 2, y);
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(40,20,5,0.8)';
    g.lineWidth = 1.5;
    g.strokeText('AGE OF EMPIRES II', W / 2, y);
  }

  private drawLoading(g: CanvasRenderingContext2D) {
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    const a = Math.min(1, this.loadT / 0.8);
    g.globalAlpha = a;
    this.title(g, H / 2 - 30, 0);
    g.globalAlpha = 1;
    const p = Math.min(1, this.loadT / 2.4);
    g.strokeStyle = '#8a6a30';
    g.strokeRect(W / 2 - 200, H / 2 + 50, 400, 14);
    g.fillStyle = '#c99a3c';
    g.fillRect(W / 2 - 198, H / 2 + 52, 396 * p, 10);
    g.fillStyle = '#a89070';
    g.font = '16px Georgia, serif';
    g.fillText('Cargando…', W / 2, H / 2 + 90);
    g.textAlign = 'left';
  }

  /** menú principal, como el del juego: el arte oficial de fondo, el logo arriba y los botones */
  private drawAge(g: CanvasRenderingContext2D) {
    g.fillStyle = '#0d0c0b';
    g.fillRect(0, 0, W, H);
    const a = Math.min(1, this.ageT / 1.2);
    g.globalAlpha = a;
    if (this.ok(this.art.hero)) {
      // un zoom lentísimo sobre el arte
      const z = 1 + Math.min(this.ageT, 30) * 0.004;
      g.drawImage(this.art.hero, W / 2 - (W * z) / 2, H / 2 - (H * z) / 2, W * z, H * z);
    }
    // oscurece abajo para que se lean los botones
    const sh = g.createLinearGradient(0, H * 0.45, 0, H);
    sh.addColorStop(0, 'rgba(0,0,0,0)');
    sh.addColorStop(1, 'rgba(0,0,0,0.85)');
    g.fillStyle = sh;
    g.fillRect(0, 0, W, H);
    const glow = 0.5 + Math.sin(this.ageT * 1.6) * 0.5;
    this.title(g, 74, glow * 0.6, 240, 150);
    // botones (piedra oscura con borde dorado, como en el juego)
    const items = ['Un jugador', 'Multijugador', 'Aprender a jugar', 'Campañas', 'Opciones', 'Salir'];
    const bw = 240;
    const bh = 40;
    items.forEach((t, i) => {
      const bx = i < 3 ? W / 2 - bw - 12 : W / 2 + 12;
      const by = 470 + (i % 3) * 50;
      const hov = i === 1;
      const gr = g.createLinearGradient(0, by, 0, by + bh);
      gr.addColorStop(0, hov ? '#4a3418' : '#2a2219');
      gr.addColorStop(1, hov ? '#2d1d0a' : '#15110c');
      g.fillStyle = gr;
      g.fillRect(bx, by, bw, bh);
      g.strokeStyle = hov ? '#f0c96a' : '#9c7a3c';
      g.lineWidth = 2;
      g.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      g.fillStyle = hov ? '#fff1c4' : '#e2cc96';
      g.font = '20px Georgia, "Times New Roman", serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(t, bx + bw / 2, by + bh / 2 + 1);
    });
    g.globalAlpha = 1;
    g.textAlign = 'left';
  }

  private drawCursor(g: CanvasRenderingContext2D) {
    const { x, y } = this.cursor;
    g.save();
    g.translate(x, y);
    g.scale(1.4, 1.4);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, 17);
    g.lineTo(4.5, 13);
    g.lineTo(7.5, 20);
    g.lineTo(10, 19);
    g.lineTo(7, 12.5);
    g.lineTo(12.5, 12.5);
    g.closePath();
    g.fillStyle = '#fff';
    g.fill();
    g.strokeStyle = '#000';
    g.lineWidth = 1;
    g.stroke();
    g.restore();
  }
}
