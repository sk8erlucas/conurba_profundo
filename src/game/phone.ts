import * as THREE from 'three';
import { smooth } from './rng';

export interface Msg {
  from: string;
  text: string;
  me?: boolean;
  time?: string;
}

const W = 540;
const H = 1180;
const FONT = '"Segoe UI", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", system-ui, sans-serif';

export const MEMBER_COLORS: Record<string, string> = {
  Luchex: '#53bdeb',
  santi_ago: '#f15c6d',
  加斯顿: '#ffd279',
  Gripal: '#a5c33a',
  Paul_ok: '#d38cf5',
};

type State = 'rest' | 'up' | 'hand' | 'down';

/**
 * Celular 3D. La pantalla es un canvas 2D usado como textura:
 * se dibuja el chat y se detecta el click por coordenadas UV.
 */
export class Phone {
  group = new THREE.Group();
  body: THREE.Mesh;
  screen: THREE.Mesh;
  state: State = 'rest';
  mode: 'off' | 'lock' | 'chat' = 'off';

  messages: Msg[] = [];
  typing: string | null = null;
  options: string[] | null = null;
  draft = '';
  glitch = 0;
  hover = -1;
  clock = '23:12';
  notification: { title: string; text: string; count: number } | null = null;
  vibrating = false;

  private canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private mat: THREE.MeshBasicMaterial;
  private glow: THREE.PointLight;
  private optionRects: { x: number; y: number; w: number; h: number }[] = [];
  private anim = 0;
  private fromPos = new THREE.Vector3();
  private fromQuat = new THREE.Quaternion();
  private handPos = new THREE.Vector3(0.0, -0.045, -0.235);
  private handQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0, 0));
  private dirty = true;
  private vibT = 0;
  private redrawT = 0;

  constructor(
    private rest: THREE.Object3D,
    private camera: THREE.Camera,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    this.g = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;

    this.body = new THREE.Mesh(
      new THREE.BoxGeometry(0.074, 0.156, 0.009),
      new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.3, metalness: 0.6 }),
    );
    this.group.add(this.body);
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, color: 0x000000, toneMapped: false });
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.148), this.mat);
    this.screen.position.z = 0.0047;
    this.group.add(this.screen);
    const cam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.003), new THREE.MeshStandardMaterial({ color: 0x050505 }));
    cam.position.set(-0.02, 0.06, -0.006);
    this.group.add(cam);
    this.glow = new THREE.PointLight(0xa8c8ff, 0, 0.9, 2);
    this.glow.position.z = 0.05;
    this.group.add(this.glow);
    rest.add(this.group);
    this.draw();
  }

  get inHand() {
    return this.state === 'hand' || this.state === 'up';
  }

  pickUp(instant = false) {
    if (this.state !== 'rest' && this.state !== 'down') return;
    this.camera.attach(this.group);
    this.fromPos.copy(this.group.position);
    this.fromQuat.copy(this.group.quaternion);
    this.state = 'up';
    this.anim = 0;
    if (instant) {
      this.state = 'hand';
      this.group.position.copy(this.handPos);
      this.group.quaternion.copy(this.handQuat);
    }
    this.vibrating = false;
    if (this.mode === 'lock') this.mode = 'chat';
    this.dirty = true;
  }

  putDown() {
    if (!this.inHand) return;
    this.rest.attach(this.group);
    this.fromPos.copy(this.group.position);
    this.fromQuat.copy(this.group.quaternion);
    this.state = 'down';
    this.anim = 0;
  }

  wake() {
    if (this.mode === 'off') this.mode = 'lock';
    this.dirty = true;
  }

  notify(title: string, text: string) {
    this.wake();
    this.notification = { title, text, count: (this.notification?.count ?? 0) + 1 };
    this.vibrating = true;
    this.vibT = 0;
    this.dirty = true;
  }

  addMessage(m: Msg) {
    this.messages.push({ time: this.clock, ...m });
    this.dirty = true;
  }
  setTyping(name: string | null) {
    this.typing = name;
    this.dirty = true;
  }
  setOptions(o: string[] | null) {
    this.options = o;
    this.hover = o ? 0 : -1;
    this.dirty = true;
  }
  setDraft(d: string) {
    this.draft = d;
    this.dirty = true;
  }
  /** mover la selección (+1 abajo, -1 arriba) */
  moveSelection(delta: number) {
    if (!this.options) return;
    const n = this.options.length;
    this.setHover((((this.hover < 0 ? 0 : this.hover) + delta) % n + n) % n);
  }

  setHover(i: number) {
    if (i !== this.hover) {
      this.hover = i;
      this.dirty = true;
    }
  }

  /** índice de la opción tocada según la UV del raycast, o -1 */
  hitOption(uv: THREE.Vector2 | undefined) {
    if (!uv || !this.options || this.state !== 'hand') return -1;
    const x = uv.x * W;
    const y = (1 - uv.y) * H;
    return this.optionRects.findIndex((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
  }

  /** devuelve true en el frame en que empieza un pulso de vibración */
  update(dt: number): boolean {
    let pulse = false;
    if (this.state === 'up' || this.state === 'down') {
      this.anim = Math.min(1, this.anim + dt / 0.45);
      const k = smooth(this.anim);
      if (this.state === 'up') {
        this.group.position.lerpVectors(this.fromPos, this.handPos, k);
        this.group.quaternion.slerpQuaternions(this.fromQuat, this.handQuat, k);
        if (this.anim >= 1) this.state = 'hand';
      } else {
        this.group.position.lerpVectors(this.fromPos, new THREE.Vector3(), k);
        this.group.quaternion.slerpQuaternions(this.fromQuat, new THREE.Quaternion(), k);
        if (this.anim >= 1) this.state = 'rest';
      }
    } else if (this.state === 'hand') {
      // pulso leve de la mano
      const t = performance.now() * 0.001;
      this.group.position.set(this.handPos.x + Math.sin(t * 1.3) * 0.0012, this.handPos.y + Math.sin(t * 1.9) * 0.0015, this.handPos.z);
    }

    if (this.vibrating && this.state === 'rest') {
      const prev = this.vibT;
      this.vibT += dt;
      const cycle = this.vibT % 2.6;
      if (prev % 2.6 > cycle || prev === 0) pulse = true;
      const on = cycle < 0.35 || (cycle > 0.5 && cycle < 0.85);
      this.group.position.set(on ? (Math.random() - 0.5) * 0.003 : 0, on ? (Math.random() - 0.5) * 0.003 : 0, 0);
    }

    const lit = this.mode !== 'off';
    this.mat.color.setScalar(lit ? 0.85 : 0);
    this.glow.intensity = lit ? 0.35 : 0;

    this.redrawT -= dt;
    if (this.glitch > 0 || (this.dirty && this.redrawT <= 0) || (this.typing && this.redrawT <= 0)) {
      this.draw();
      this.dirty = false;
      this.redrawT = 0.05;
    }
    return pulse;
  }

  // ---------------- dibujo ----------------
  private draw() {
    const g = this.g;
    g.clearRect(0, 0, W, H);
    if (this.mode === 'lock') this.drawLock();
    else if (this.mode === 'chat') this.drawChat();
    else {
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
    }
    if (this.glitch > 0) this.drawGlitch(this.glitch);
    this.tex.needsUpdate = true;
  }

  private rr(x: number, y: number, w: number, h: number, r: number) {
    const g = this.g;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
  }

  private wrap(text: string, max: number) {
    const g = this.g;
    const words = text.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? cur + ' ' + w : w;
      if (g.measureText(test).width <= max) cur = test;
      else if (g.measureText(w).width > max) {
        // palabra sin espacios (chino): cortar por caracter
        for (const ch of w) {
          if (g.measureText(cur + ch).width > max) {
            lines.push(cur);
            cur = ch;
          } else cur += ch;
        }
      } else {
        if (cur) lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  private statusBar(light = true) {
    const g = this.g;
    g.fillStyle = light ? '#e9edef' : '#111';
    g.font = `600 26px ${FONT}`;
    g.textAlign = 'left';
    g.fillText(this.clock, 36, 46);
    g.textAlign = 'right';
    g.fillText('▂▄▆  4G  23%', W - 36, 46);
  }

  private drawLock() {
    const g = this.g;
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#1b1530');
    grad.addColorStop(1, '#06050c');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    this.statusBar();
    g.fillStyle = '#e9edef';
    g.textAlign = 'center';
    g.font = `200 150px ${FONT}`;
    g.fillText(this.clock, W / 2, 270);
    g.font = `400 30px ${FONT}`;
    g.fillText('domingo, 23 de noviembre', W / 2, 320);
    if (this.notification) {
      const n = this.notification;
      g.fillStyle = 'rgba(60,60,72,0.85)';
      this.rr(30, 400, W - 60, 170, 28);
      g.fill();
      g.fillStyle = '#25d366';
      g.beginPath();
      g.arc(80, 450, 26, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.font = `600 22px ${FONT}`;
      g.textAlign = 'center';
      g.fillText('⚔', 80, 458);
      g.textAlign = 'left';
      g.font = `600 28px ${FONT}`;
      g.fillText(n.title, 124, 445);
      g.font = `400 26px ${FONT}`;
      g.fillStyle = '#d0d0d8';
      g.fillText(n.text.length > 32 ? n.text.slice(0, 31) + '…' : n.text, 124, 485);
      g.fillStyle = '#9a9aa8';
      g.font = `400 22px ${FONT}`;
      g.fillText(`${n.count} mensaje${n.count > 1 ? 's' : ''} nuevo${n.count > 1 ? 's' : ''} · ahora`, 124, 530);
    }
    g.fillStyle = '#e9edef';
    g.textAlign = 'center';
    g.font = `400 24px ${FONT}`;
    g.fillText('Deslizá para desbloquear', W / 2, H - 80);
  }

  private drawChat() {
    const g = this.g;
    g.fillStyle = '#0b141a';
    g.fillRect(0, 0, W, H);
    // patrón tenue de fondo
    g.fillStyle = 'rgba(255,255,255,0.025)';
    for (let y = 0; y < H; y += 46) for (let x = (y / 46) % 2 ? 0 : 23; x < W; x += 46) g.fillRect(x, y, 4, 4);

    // header
    g.fillStyle = '#1f2c34';
    g.fillRect(0, 0, W, 170);
    this.statusBar();
    g.fillStyle = '#e9edef';
    g.font = `400 40px ${FONT}`;
    g.textAlign = 'left';
    g.fillText('‹', 20, 125);
    g.fillStyle = '#3b4a54';
    g.beginPath();
    g.arc(90, 112, 34, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e9edef';
    g.font = `600 30px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('⚔', 90, 123);
    g.textAlign = 'left';
    g.font = `600 30px ${FONT}`;
    g.fillText('Age of empires lovers', 140, 108);
    g.font = `400 22px ${FONT}`;
    if (this.typing) {
      g.fillStyle = '#25d366';
      g.fillText(`${this.typing} está escribiendo…`, 140, 140);
    } else {
      g.fillStyle = '#8696a0';
      g.fillText('Luchex, santi_ago, 加斯顿, Gripal, Paul_ok, Vos', 140, 140);
    }

    // footer: opciones o barra de texto
    this.optionRects = [];
    let bottom = H - 20;
    if (this.options) {
      const oh = 92;
      const gap = 14;
      const total = this.options.length * (oh + gap) + 44;
      let y = H - total - 10;
      g.fillStyle = '#111b21';
      g.fillRect(0, y - 20, W, H - y + 20);
      g.fillStyle = '#8696a0';
      g.font = `400 22px ${FONT}`;
      g.textAlign = 'center';
      g.fillText('Responder:', W / 2, y - 26 + 20);
      y += 20;
      this.options.forEach((o, i) => {
        const r = { x: 30, y, w: W - 60, h: oh };
        this.optionRects.push(r);
        g.fillStyle = i === this.hover ? '#00a884' : '#202c33';
        this.rr(r.x, r.y, r.w, r.h, 22);
        g.fill();
        g.strokeStyle = '#00a884';
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = i === this.hover ? '#0b141a' : '#e9edef';
        g.font = `500 28px ${FONT}`;
        g.fillText(`${i + 1} · ${o}`, W / 2, y + oh / 2 + 10);
        y += oh + gap;
      });
      g.fillStyle = '#8696a0';
      g.font = `400 21px ${FONT}`;
      g.fillText('Mouse / rueda / 1-2-3 para elegir · Click para enviar', W / 2, y + 16);
      bottom = H - total - 50;
    } else {
      g.fillStyle = '#1f2c34';
      this.rr(20, H - 100, W - 130, 76, 38);
      g.fill();
      g.font = `400 28px ${FONT}`;
      g.textAlign = 'left';
      g.fillStyle = this.draft ? '#e9edef' : '#8696a0';
      const caret = this.draft && Math.floor(performance.now() / 400) % 2 ? '|' : '';
      g.fillText(this.draft ? this.draft + caret : 'Mensaje', 50, H - 52);
      g.fillStyle = '#00a884';
      g.beginPath();
      g.arc(W - 62, H - 62, 38, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0b141a';
      g.font = `600 30px ${FONT}`;
      g.textAlign = 'center';
      g.fillText('➤', W - 60, H - 52);
      bottom = H - 120;
    }

    // mensajes, de abajo hacia arriba
    g.font = `400 28px ${FONT}`;
    const maxW = W * 0.68;
    let y = bottom;
    for (let i = this.messages.length - 1; i >= 0 && y > 190; i--) {
      const m = this.messages[i];
      g.font = `400 28px ${FONT}`;
      const lines = this.wrap(m.text, maxW - 40);
      const showName = !m.me && (i === 0 || this.messages[i - 1].from !== m.from);
      const lineH = 36;
      const h = 22 + lines.length * lineH + 26 + (showName ? 32 : 0);
      const textW = Math.max(...lines.map((l) => g.measureText(l).width), showName ? g.measureText(m.from).width : 0, 90);
      const bw = Math.min(maxW, textW + 40 + 60);
      y -= h + 10;
      const x = m.me ? W - bw - 24 : 24;
      g.fillStyle = m.me ? '#005c4b' : '#202c33';
      this.rr(x, y, bw, h, 18);
      g.fill();
      let ty = y + 12;
      if (showName) {
        g.fillStyle = MEMBER_COLORS[m.from] ?? '#53bdeb';
        g.font = `600 24px ${FONT}`;
        g.textAlign = 'left';
        g.fillText(m.from, x + 20, ty + 24);
        ty += 32;
      }
      g.fillStyle = '#e9edef';
      g.font = `400 28px ${FONT}`;
      g.textAlign = 'left';
      for (const l of lines) {
        g.fillText(l, x + 20, ty + 30);
        ty += lineH;
      }
      g.fillStyle = 'rgba(233,237,239,0.6)';
      g.font = `400 18px ${FONT}`;
      g.textAlign = 'right';
      g.fillText(m.time + (m.me ? '  ✓✓' : ''), x + bw - 16, y + h - 12);
    }
  }

  private drawGlitch(k: number) {
    const g = this.g;
    // cortes horizontales desplazados
    for (let i = 0; i < 18 * k; i++) {
      const y = Math.random() * H;
      const h = 4 + Math.random() * 60;
      const dx = (Math.random() - 0.5) * 160 * k;
      g.drawImage(this.canvas, 0, y, W, h, dx, y, W, h);
    }
    // barras de color
    for (let i = 0; i < 6 * k; i++) {
      g.fillStyle = ['rgba(255,0,60,0.35)', 'rgba(0,255,200,0.3)', 'rgba(255,255,255,0.5)'][i % 3];
      g.fillRect(0, Math.random() * H, W, 2 + Math.random() * 10);
    }
    // nieve
    for (let i = 0; i < 2200 * k; i++) {
      const v = Math.floor(Math.random() * 255);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(Math.random() * W, Math.random() * H, 3, 3);
    }
    // líneas de barrido
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2);
    if (Math.random() < 0.08 * k) {
      g.globalCompositeOperation = 'difference';
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
    }
  }
}
