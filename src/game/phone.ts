import * as THREE from 'three';
import { smooth } from './rng';

export interface Msg {
  from: string;
  text: string;
  me?: boolean;
  time?: string;
  /** sin señal: queda esperando */
  pending?: boolean;
  kind?: 'text' | 'location' | 'photo';
  /** la imagen de un mensaje 'photo' */
  img?: HTMLCanvasElement;
}

export interface Chat {
  id: string;
  name: string;
  members: string;
  color: string;
  icon: string;
  messages: Msg[];
  typing: string | null;
  unread: number;
  options: string[] | null;
}

type View =
  | { kind: 'lock' }
  | { kind: 'home' }
  | { kind: 'chats' }
  | { kind: 'chat'; id: string }
  | { kind: 'photos' }
  | { kind: 'photo'; i: number }
  | { kind: 'maps' }
  | { kind: 'settings' }
  /** caminando: la linterna (pantalla grande, se usa con F) */
  | { kind: 'torch' };

interface Btn {
  x: number;
  y: number;
  w: number;
  h: number;
  action: () => void;
}

const W = 540;
const H = 1180;
const FONT = '"Segoe UI", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", system-ui, sans-serif';

export const MEMBER_COLORS: Record<string, string> = {
  Luchex: '#53bdeb',
  santi_ago: '#f15c6d',
  Gasoil: '#ffd279',
  Gripal: '#a5c33a',
  Paul_ok: '#d38cf5',
  Mamá: '#ff9f7a',
};

const PHOTOS: { title: string; date: string; draw: (g: CanvasRenderingContext2D, s: number) => void }[] = [
  {
    title: 'Asado en lo de Luchex',
    date: 'domingo 16 de noviembre',
    draw: (g, s) => {
      const gr = g.createRadialGradient(s * 0.5, s * 0.75, 10, s * 0.5, s * 0.75, s * 0.7);
      gr.addColorStop(0, '#ffb347');
      gr.addColorStop(1, '#2a1208');
      g.fillStyle = gr;
      g.fillRect(0, 0, s, s);
      g.fillStyle = '#120804';
      for (let i = 0; i < 5; i++) {
        const x = s * (0.12 + i * 0.19);
        g.beginPath();
        g.arc(x, s * 0.42, s * 0.06, 0, Math.PI * 2);
        g.fill();
        g.fillRect(x - s * 0.07, s * 0.48, s * 0.14, s * 0.4);
      }
    },
  },
  {
    title: 'LAN 2019',
    date: '14 de julio de 2019',
    draw: (g, s) => {
      g.fillStyle = '#07090f';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 4; i++) {
        const x = s * (0.06 + i * 0.24);
        g.fillStyle = ['#3a7a3a', '#6a5a2a', '#2a4a7a', '#7a3a3a'][i];
        g.fillRect(x, s * 0.35, s * 0.2, s * 0.15);
        g.fillStyle = '#000';
        g.beginPath();
        g.arc(x + s * 0.1, s * 0.66, s * 0.07, 0, Math.PI * 2);
        g.fill();
      }
    },
  },
  {
    title: 'Captura de pantalla',
    date: 'ayer',
    draw: (g, s) => {
      g.fillStyle = '#2f4a1e';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 60; i++) {
        g.fillStyle = i % 3 ? '#3d5c26' : '#24391a';
        g.fillRect(((i * 37) % s) | 0, ((i * 71) % s) | 0, 14, 10);
      }
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(0, s * 0.4, s, s * 0.2);
      g.fillStyle = '#d33';
      g.font = `700 ${s * 0.09}px ${FONT}`;
      g.textAlign = 'center';
      g.fillText('DERROTA', s / 2, s * 0.53);
    },
  },
  {
    title: 'Atardecer',
    date: 'martes',
    draw: (g, s) => {
      const gr = g.createLinearGradient(0, 0, 0, s);
      gr.addColorStop(0, '#2b3a6b');
      gr.addColorStop(0.6, '#e07a3f');
      gr.addColorStop(1, '#1a0f0a');
      g.fillStyle = gr;
      g.fillRect(0, 0, s, s);
      g.fillStyle = '#0d0806';
      g.fillRect(0, s * 0.72, s, s * 0.28);
    },
  },
  {
    title: 'Captura',
    date: 'hoy, 22:41',
    draw: (g, s) => {
      g.fillStyle = '#0b141a';
      g.fillRect(0, 0, s, s);
      g.fillStyle = '#202c33';
      for (let i = 0; i < 4; i++) g.fillRect(s * 0.06, s * (0.12 + i * 0.2), s * (0.5 + (i % 2) * 0.2), s * 0.12);
    },
  },
  {
    title: 'IMG_2313',
    date: 'hoy, 23:13',
    draw: (g, s) => {
      // un auto visto desde atrás, en la oscuridad. ¿Quién sacó esta foto?
      g.fillStyle = '#030303';
      g.fillRect(0, 0, s, s);
      const gr = g.createRadialGradient(s * 0.5, s * 0.1, 0, s * 0.5, s * 0.1, s * 0.6);
      gr.addColorStop(0, 'rgba(255,150,60,0.35)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, s, s);
      g.fillStyle = '#121010';
      g.fillRect(s * 0.28, s * 0.52, s * 0.44, s * 0.2);
      g.fillRect(s * 0.34, s * 0.42, s * 0.32, s * 0.12);
      g.fillStyle = '#ff2a1a';
      g.fillRect(s * 0.3, s * 0.6, s * 0.06, s * 0.03);
      g.fillRect(s * 0.64, s * 0.6, s * 0.06, s * 0.03);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`;
        g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
      }
    },
  },
];

/**
 * 'rest'/'down' = en el asiento · 'up'/'hand' = en la mano, en el auto (el mouse mueve el dedo)
 * 'low' = caminando, abajo a la derecha con la linterna · 'pocket' = guardado en el bolsillo
 * 'read' = caminando, levantado para leer (se sigue mirando con el mouse)
 */
type PhoneState = 'rest' | 'up' | 'hand' | 'down' | 'low' | 'pocket' | 'read';

/**
 * Celular 3D. La pantalla es un canvas 2D usado como textura.
 * Con el celular en la mano, el mouse mueve un "dedo" (cursor) sobre la pantalla.
 */
export class Phone {
  group = new THREE.Group();
  body: THREE.Mesh;
  state: PhoneState = 'rest';
  screenOn = false;
  view: View = { kind: 'lock' };
  private history: View[] = [];

  chats: Record<string, Chat> = {};
  private chatOrder: string[] = [];
  signal = 3;
  battery = 23;
  clock = '23:12';
  flashlight = false;
  sharingLocation = false;
  notification: { chatId: string; from: string; text: string; count: number } | null = null;
  vibrating = false;
  draft = '';
  /** glitch fuerte (eventos) */
  glitch = 0;
  private micro = 0;
  private microNext = 9;

  cursor = new THREE.Vector2(W / 2, H * 0.62);
  onOption?: (chatId: string, i: number) => void;

  private canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private mat: THREE.MeshBasicMaterial;
  private glow: THREE.PointLight;
  private torch: THREE.SpotLight;
  private buttons: Btn[] = [];
  private anim = 0;
  private fromPos = new THREE.Vector3();
  private fromQuat = new THREE.Quaternion();
  private handPos = new THREE.Vector3(0.0, -0.03, -0.175);
  private handQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0, 0));
  /** caminando: abajo a la derecha, inclinado hacia la cara (se ve la mitad de arriba) */
  private lowPos = new THREE.Vector3(0.15, -0.18, -0.3);
  private lowQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55, 0.22, 0.1));
  private lowAnim = 1;
  /** en el bolsillo: abajo, fuera de la vista */
  private pocketPos = new THREE.Vector3(0.2, -0.5, -0.12);
  private pocketQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.3, 0.3, 0.2));
  /** guardándolo: pasa por acá (se ve cómo lo levanta y lo baja al bolsillo) */
  private viaPos = new THREE.Vector3(0.12, -0.14, -0.3);
  /** caminando y leyendo: adelante, un poco a la derecha y abajo */
  private readPos = new THREE.Vector3(0.035, -0.045, -0.2);
  private readQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18, -0.1, 0));
  private stowing = false;
  /** linterna prendida caminando (la luz la pone el que camina; acá solo la pantalla) */
  lamp = false;
  private dirty = true;
  private vibT = 0;
  private redrawT = 0;
  private blinkT = 0;
  private photoCache: HTMLCanvasElement[] = [];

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
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.148), this.mat);
    screen.position.z = 0.0055;
    this.group.add(screen);
    const cam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.003), new THREE.MeshStandardMaterial({ color: 0x050505 }));
    cam.position.set(-0.02, 0.06, -0.006);
    this.group.add(cam);
    this.glow = new THREE.PointLight(0xa8c8ff, 0, 0.6, 2);
    this.glow.position.z = 0.05;
    this.group.add(this.glow);
    // linterna: sale por la parte de atrás del celular
    this.torch = new THREE.SpotLight(0xf4f8ff, 0, 22, 0.55, 0.6, 1.5);
    this.torch.position.set(-0.02, 0.06, -0.01);
    this.torch.target.position.set(-0.02, 0.06, -2);
    this.torch.visible = false;
    this.group.add(this.torch, this.torch.target);
    rest.add(this.group);

    this.addChat({ id: 'grupo', name: 'Age of empires lovers', members: 'Luchex, santi_ago, Gasoil, Gripal, Paul_ok, Vos', color: '#3b4a54', icon: '⚔' });
    this.addChat({ id: 'mama', name: 'Mamá', members: 'en línea hace 1 h', color: '#7a4a3a', icon: 'M' }, [
      { from: 'Mamá', text: 'Avisame cuando llegues', time: '21:58' },
      { from: 'Mamá', text: '¿Llevaste abrigo? Dicen que refresca', time: '22:01' },
      { from: 'Vos', text: 'sí ma', me: true, time: '22:03' },
    ]);
    this.addChat({ id: 'gasoil', name: 'Gasoil', members: 'últ. vez hoy a las 11:40', color: '#7a6a2a', icon: 'G' }, [
      { from: 'Gasoil', text: 'mirá el video que te pasé jajaja', time: 'ayer' },
      { from: 'Vos', text: 'jajaja enfermo', me: true, time: 'ayer' },
      { from: 'Gasoil', text: 'cuando vuelvo armamos una LAN como las de antes', time: 'ayer' },
    ]);
    this.addChat({ id: 'remis', name: 'Remis Ya', members: 'cuenta de empresa', color: '#2a4a7a', icon: 'R' }, [
      { from: 'Remis Ya', text: 'Su móvil está en camino. Patente AB 123 CD.', time: 'lun' },
      { from: 'Remis Ya', text: '¿Cómo calificaría su viaje?', time: 'lun' },
    ]);
    this.draw();
  }

  private addChat(c: Omit<Chat, 'messages' | 'typing' | 'unread' | 'options'>, messages: Msg[] = []) {
    this.chats[c.id] = { ...c, messages, typing: null, unread: 0, options: null };
    this.chatOrder.push(c.id);
  }

  get inHand() {
    return this.state === 'hand' || this.state === 'up';
  }

  isViewing(chatId: string) {
    return (this.state === 'hand' || this.state === 'read') && this.view.kind === 'chat' && this.view.id === chatId;
  }

  /** caminando: ¿lo tiene afuera (con la linterna o leyendo)? */
  get out() {
    return this.state === 'low' || this.state === 'read';
  }

  // ---------------- acciones ----------------
  pickUp(instant = false) {
    if (this.state !== 'rest' && this.state !== 'down') return;
    this.camera.attach(this.group);
    this.fromPos.copy(this.group.position);
    this.fromQuat.copy(this.group.quaternion);
    this.state = 'up';
    this.anim = 0;
    this.vibrating = false;
    this.screenOn = true;
    // desbloquea: si hay notificación, abre ese chat
    if (this.notification) {
      const id = this.notification.chatId;
      this.notification = null;
      this.openChat(id);
    } else if (this.view.kind === 'lock') this.setView({ kind: 'home' }, false);
    this.cursor.set(W / 2, H * 0.62);
    if (instant) {
      this.state = 'hand';
      this.group.position.copy(this.handPos);
      this.group.quaternion.copy(this.handQuat);
    }
    this.dirty = true;
  }

  /**
   * Lo guarda en el bolsillo. Si está en el asiento, primero lo levanta (se ve) y después lo baja.
   * `instant`: directo, sin animación (durante un fundido).
   */
  stow(instant = false) {
    if (this.state === 'pocket') return;
    if (this.group.parent !== this.camera) this.camera.attach(this.group);
    this.fromPos.copy(this.group.position);
    this.fromQuat.copy(this.group.quaternion);
    this.stowing = this.state === 'rest' || this.state === 'down';
    this.state = 'pocket';
    this.lamp = false;
    this.anim = instant ? 1 : 0;
    this.history = [];
    this.view = { kind: 'lock' };
    if (instant) {
      this.group.position.copy(this.pocketPos);
      this.group.quaternion.copy(this.pocketQuat);
      this.group.visible = false;
    }
    this.dirty = true;
  }

  /** caminando: lo saca del bolsillo, para la linterna ('low') o para leer ('read') */
  takeOut(to: 'low' | 'read') {
    if (this.state === to) return;
    if (this.group.parent !== this.camera) this.camera.attach(this.group);
    if (this.state === 'pocket' && !this.group.visible) {
      this.group.position.copy(this.pocketPos);
      this.group.quaternion.copy(this.pocketQuat);
    }
    this.group.visible = true;
    this.fromPos.copy(this.group.position);
    this.fromQuat.copy(this.group.quaternion);
    this.state = to;
    this.lowAnim = 0;
    this.vibrating = false;
    this.screenOn = true;
    if (to === 'low') {
      this.history = [];
      this.view = { kind: 'torch' };
    } else {
      // abre lo que llegó (o el grupo)
      const id = this.notification?.chatId ?? 'grupo';
      this.notification = null;
      this.openChat(id);
    }
    this.dirty = true;
  }

  setLamp(on: boolean) {
    this.lamp = on;
    this.dirty = true;
  }

  putDown() {
    if (this.state === 'rest' || this.state === 'down') return;
    this.lamp = false;
    if (!this.inHand) this.view = { kind: 'lock' };
    if (this.state === 'pocket' && !this.group.visible) {
      this.group.position.copy(this.pocketPos);
      this.group.quaternion.copy(this.pocketQuat);
    }
    this.group.visible = true;
    this.rest.attach(this.group);
    this.fromPos.copy(this.group.position);
    this.fromQuat.copy(this.group.quaternion);
    this.state = 'down';
    this.anim = 0;
  }

  wake() {
    this.screenOn = true;
    this.dirty = true;
  }

  moveCursor(dx: number, dy: number) {
    if (this.state !== 'hand') return;
    if (!dx && !dy) return;
    this.cursor.x = THREE.MathUtils.clamp(this.cursor.x + dx, 10, W - 10);
    this.cursor.y = THREE.MathUtils.clamp(this.cursor.y + dy, 10, H - 10);
    this.dirty = true;
  }

  /** tocar la pantalla donde está el dedo; devuelve true si tocó algo */
  tap() {
    if (this.state !== 'hand') return false;
    const b = this.buttonAt(this.cursor.x, this.cursor.y);
    if (b) b.action();
    this.dirty = true;
    return !!b;
  }

  /** atajo de teclado 1-2-3 */
  pressOption(i: number) {
    if (this.state !== 'hand' || this.view.kind !== 'chat') return false;
    const c = this.chats[this.view.id];
    if (!c.options || i >= c.options.length) return false;
    this.onOption?.(c.id, i);
    return true;
  }

  back() {
    if (this.state !== 'hand') return false;
    const prev = this.history.pop();
    if (!prev) return false;
    this.view = prev;
    this.dirty = true;
    return true;
  }

  private setView(v: View, push = true) {
    if (push) this.history.push(this.view);
    this.view = v;
    if (v.kind === 'chat') this.chats[v.id].unread = 0;
    this.dirty = true;
  }

  openChat(id: string) {
    this.history = [{ kind: 'home' }, { kind: 'chats' }];
    this.setView({ kind: 'chat', id }, false);
  }

  /** llega un mensaje. Si no lo estás mirando, notifica y vibra */
  receive(chatId: string, from: string, text: string) {
    const c = this.chats[chatId];
    c.messages.push({ from, text, time: this.clock });
    if (!this.isViewing(chatId)) {
      c.unread++;
      this.screenOn = true;
      if (this.state === 'low' || this.state === 'pocket' || this.state === 'read') {
        this.notification = { chatId, from, text, count: (this.notification?.count ?? 0) + 1 };
        this.vibrating = true;
        this.vibT = 0;
      } else if (this.state === 'rest' || this.state === 'down') {
        this.view = { kind: 'lock' };
        this.notification = { chatId, from, text, count: (this.notification?.count ?? 0) + 1 };
        this.vibrating = true;
        this.vibT = 0;
      }
    }
    this.dirty = true;
  }

  sendMine(chatId: string, text: string, kind: 'text' | 'location' | 'photo' = 'text', img?: HTMLCanvasElement) {
    this.chats[chatId].messages.push({ from: 'Vos', text, me: true, time: this.clock, pending: this.signal === 0, kind, img });
    if (kind === 'location') this.sharingLocation = true;
    this.dirty = true;
  }

  setTyping(chatId: string, name: string | null) {
    this.chats[chatId].typing = this.signal === 0 ? null : name;
    this.dirty = true;
  }

  setOptions(chatId: string, o: string[] | null) {
    this.chats[chatId].options = o;
    this.dirty = true;
  }

  setDraft(d: string) {
    this.draft = d;
    this.dirty = true;
  }

  setSignal(n: number) {
    this.signal = n;
    if (n > 0) for (const c of Object.values(this.chats)) for (const m of c.messages) m.pending = false;
    this.dirty = true;
  }

  /** vuelve a vibrar (recordatorio) */
  ring() {
    this.screenOn = true;
    if (this.state === 'rest') {
      this.vibrating = true;
      this.vibT = 0;
    }
    this.dirty = true;
  }

  /** micro-glitch puntual pedido por la historia */
  flicker(dur = 0.15) {
    this.micro = Math.max(this.micro, dur);
  }

  private buttonAt(x: number, y: number) {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
    }
    return null;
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
    } else if (this.state === 'pocket') {
      if (this.anim < 1) {
        // del asiento: sube a la vista y baja al bolsillo; de la mano: baja directo
        this.anim = Math.min(1, this.anim + dt / (this.stowing ? 1.1 : 0.45));
        const k = smooth(this.anim);
        if (this.stowing) {
          const a = 1 - k;
          this.group.position
            .copy(this.fromPos)
            .multiplyScalar(a * a)
            .addScaledVector(this.viaPos, 2 * a * k)
            .addScaledVector(this.pocketPos, k * k);
        } else this.group.position.lerpVectors(this.fromPos, this.pocketPos, k);
        this.group.quaternion.slerpQuaternions(this.fromQuat, this.pocketQuat, k);
        if (this.anim >= 1) this.group.visible = false;
      }
      if (this.vibrating) {
        // en el bolsillo no se ve: solo el zumbido
        const prev = this.vibT;
        this.vibT += dt;
        if ((prev % 2.6 > this.vibT % 2.6 || prev === 0) && this.vibT < 5.2) pulse = true;
        if (this.vibT > 5.2) this.vibrating = false;
      }
    } else if (this.state === 'read') {
      this.lowAnim = Math.min(1, this.lowAnim + dt / 0.45);
      const k = smooth(this.lowAnim);
      const t = performance.now() * 0.001;
      this.group.position.lerpVectors(this.fromPos, this.readPos, k);
      this.group.position.x += Math.sin(t * 1.3) * 0.0012 * k;
      this.group.position.y += Math.sin(t * 1.9) * 0.0015 * k;
      this.group.quaternion.slerpQuaternions(this.fromQuat, this.readQuat, k);
    } else if (this.state === 'low') {
      this.lowAnim = Math.min(1, this.lowAnim + dt / 0.5);
      const k = smooth(this.lowAnim);
      const t = performance.now() * 0.001;
      this.group.position.lerpVectors(this.fromPos, this.lowPos, k);
      this.group.position.y += Math.sin(t * 1.7) * 0.002 * k;
      this.group.quaternion.slerpQuaternions(this.fromQuat, this.lowQuat, k);
      if (this.vibrating) {
        const prev = this.vibT;
        this.vibT += dt;
        const cycle = this.vibT % 2.6;
        if (prev % 2.6 > cycle || prev === 0) pulse = true;
        if (cycle < 0.35 || (cycle > 0.5 && cycle < 0.85)) this.group.position.x += (Math.random() - 0.5) * 0.004;
        if (this.vibT > 5.2) this.vibrating = false;
      }
    } else if (this.state === 'hand') {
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
      if (this.vibT > 7.8) {
        this.vibrating = false; // vibra 3 veces y para
        this.group.position.set(0, 0, 0);
      }
    }

    // micro-glitches: algo anda mal todo el tiempo, pero sin molestar la lectura
    if (this.screenOn) {
      this.microNext -= dt;
      if (this.microNext <= 0) {
        this.microNext = 8 + Math.random() * 16;
        this.micro = 0.05 + Math.random() * 0.14;
      }
    }
    const microOn = this.micro > 0;
    this.micro = Math.max(0, this.micro - dt);

    let bright = this.screenOn ? 0.85 : 0;
    if (microOn) bright *= 0.45 + Math.random() * 0.6;
    this.mat.color.setScalar(bright);
    const low = this.state === 'low';
    this.glow.intensity =
      this.screenOn && this.state !== 'pocket'
        ? (this.inHand || this.state === 'read' ? 0.3 : low ? (this.lamp ? 0.22 : 0.12) : 0.08) * (microOn ? 0.5 : 1)
        : 0;
    this.torch.intensity = 60;
    const torchOn = this.flashlight && !low;
    if (this.torch.visible !== torchOn) this.torch.visible = torchOn;

    // redibujar (y subir la textura a la GPU) SOLO si cambió algo
    this.redrawT -= dt;
    this.blinkT -= dt;
    const animated = this.glitch > 0 || microOn;
    if (this.blinkT <= 0) {
      this.blinkT = 0.4;
      // cosas que se mueven solas: cursor de escritura, mapa
      if (this.state === 'hand' && (this.draft || this.view.kind === 'maps')) this.dirty = true;
    }
    if ((this.dirty || animated) && this.redrawT <= 0) {
      this.draw(microOn);
      this.dirty = false;
      this.redrawT = 1 / 30;
    }
    return pulse;
  }

  private anyTyping() {
    return this.view.kind === 'chat' && !!this.chats[this.view.id].typing;
  }

  // ---------------- dibujo ----------------
  private draw(micro = false) {
    const g = this.g;
    this.buttons = [];
    g.clearRect(0, 0, W, H);
    if (!this.screenOn) {
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
    } else {
      const v = this.view;
      if (v.kind === 'lock') this.drawLock();
      else if (v.kind === 'home') this.drawHome();
      else if (v.kind === 'chats') this.drawChats();
      else if (v.kind === 'chat') this.drawChat(this.chats[v.id]);
      else if (v.kind === 'photos') this.drawPhotos();
      else if (v.kind === 'photo') this.drawPhoto(v.i);
      else if (v.kind === 'maps') this.drawMaps();
      else if (v.kind === 'torch') this.drawTorch();
      else this.drawSettings();
      if (this.state === 'hand') this.drawCursor();
    }
    if (micro) this.drawMicro();
    if (this.glitch > 0) this.drawGlitch(this.glitch);
    this.tex.needsUpdate = true;
  }

  private rr(x: number, y: number, w: number, h: number, r: number) {
    this.g.beginPath();
    this.g.roundRect(x, y, w, h, r);
  }

  /** registra una zona tocable; devuelve si el dedo está encima */
  private btn(x: number, y: number, w: number, h: number, action: () => void) {
    this.buttons.push({ x, y, w, h, action });
    return this.state === 'hand' && this.cursor.x >= x && this.cursor.x <= x + w && this.cursor.y >= y && this.cursor.y <= y + h;
  }

  private wrap(text: string, max: number) {
    const g = this.g;
    const lines: string[] = [];
    let cur = '';
    for (const w of text.split(' ')) {
      const test = cur ? cur + ' ' + w : w;
      if (g.measureText(test).width <= max) cur = test;
      else if (g.measureText(w).width > max) {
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

  private statusBar() {
    const g = this.g;
    g.fillStyle = '#e9edef';
    g.font = `600 26px ${FONT}`;
    g.textAlign = 'left';
    g.fillText(this.clock, 36, 46);
    g.textAlign = 'right';
    const net = this.signal === 0 ? 'Sin servicio' : `${'▂▄▆█'.slice(0, this.signal)}  4G`;
    g.fillStyle = this.signal === 0 ? '#ff6b6b' : '#e9edef';
    g.fillText(`${net}   ${this.battery}%`, W - 36, 46);
  }

  private header(title: string, sub: string, avatar?: { color: string; icon: string }) {
    const g = this.g;
    g.fillStyle = '#1f2c34';
    g.fillRect(0, 0, W, 170);
    this.statusBar();
    const hb = this.btn(0, 64, 80, 100, () => this.back());
    g.fillStyle = hb ? '#00a884' : '#e9edef';
    g.font = `400 54px ${FONT}`;
    g.textAlign = 'left';
    g.fillText('‹', 22, 130);
    let tx = 80;
    if (avatar) {
      g.fillStyle = avatar.color;
      g.beginPath();
      g.arc(112, 112, 32, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#e9edef';
      g.font = `600 28px ${FONT}`;
      g.textAlign = 'center';
      g.fillText(avatar.icon, 112, 122);
      tx = 158;
    }
    g.textAlign = 'left';
    g.fillStyle = '#e9edef';
    g.font = `600 30px ${FONT}`;
    g.fillText(title, tx, 108);
    g.font = `400 21px ${FONT}`;
    g.fillStyle = sub.includes('escribiendo') ? '#25d366' : sub.includes('conexión') ? '#ff8a6b' : '#8696a0';
    g.fillText(sub.length > 40 ? sub.slice(0, 39) + '…' : sub, tx, 140);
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
    const n = this.notification;
    if (n) {
      g.fillStyle = 'rgba(60,60,72,0.85)';
      this.rr(30, 400, W - 60, 170, 28);
      g.fill();
      g.fillStyle = '#25d366';
      g.beginPath();
      g.arc(80, 450, 26, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.font = `600 22px ${FONT}`;
      g.fillText('✉', 80, 458);
      g.textAlign = 'left';
      g.font = `600 28px ${FONT}`;
      g.fillText(this.chats[n.chatId].name, 124, 445);
      g.font = `400 26px ${FONT}`;
      g.fillStyle = '#d0d0d8';
      const t = `${n.from}: ${n.text}`;
      g.fillText(t.length > 30 ? t.slice(0, 29) + '…' : t, 124, 485);
      g.fillStyle = '#9a9aa8';
      g.font = `400 22px ${FONT}`;
      g.fillText(`${n.count} mensaje${n.count > 1 ? 's' : ''} nuevo${n.count > 1 ? 's' : ''} · ahora`, 124, 530);
    }
  }

  private drawHome() {
    const g = this.g;
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#16213a');
    grad.addColorStop(1, '#0a0710');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    this.statusBar();
    g.fillStyle = '#e9edef';
    g.textAlign = 'center';
    g.font = `200 110px ${FONT}`;
    g.fillText(this.clock, W / 2, 220);
    g.font = `400 26px ${FONT}`;
    g.fillText('domingo, 23 de noviembre', W / 2, 264);

    const unread = Object.values(this.chats).reduce((a, c) => a + c.unread, 0);
    const apps: { name: string; color: string; glyph: string; badge?: number; go: () => void }[] = [
      { name: 'Chats', color: '#1faa59', glyph: '✉', badge: unread, go: () => this.setView({ kind: 'chats' }) },
      { name: 'Fotos', color: '#e0762b', glyph: '▣', go: () => this.setView({ kind: 'photos' }) },
      { name: 'Mapas', color: '#2f6fd6', glyph: '➤', go: () => this.setView({ kind: 'maps' }) },
      { name: 'Ajustes', color: '#5b6470', glyph: '⚙', go: () => this.setView({ kind: 'settings' }) },
    ];
    const size = 104;
    const gap = (W - size * 4) / 5;
    apps.forEach((a, i) => {
      const x = gap + i * (size + gap);
      const y = 760;
      const hv = this.btn(x, y, size, size + 40, a.go);
      g.fillStyle = a.color;
      this.rr(x, y, size, size, 26);
      g.fill();
      if (hv) {
        g.fillStyle = 'rgba(255,255,255,0.18)';
        this.rr(x, y, size, size, 26);
        g.fill();
      }
      g.fillStyle = '#fff';
      g.font = `500 52px "Segoe UI Symbol", ${FONT}`;
      g.textAlign = 'center';
      g.fillText(a.glyph, x + size / 2, y + 70);
      g.font = `400 22px ${FONT}`;
      g.fillText(a.name, x + size / 2, y + size + 32);
      if (a.badge) {
        g.fillStyle = '#e0403a';
        g.beginPath();
        g.arc(x + size - 6, y + 6, 20, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#fff';
        g.font = `600 22px ${FONT}`;
        g.fillText(String(a.badge), x + size - 6, y + 14);
      }
    });
    g.fillStyle = 'rgba(255,255,255,0.5)';
    this.rr(W / 2 - 80, H - 30, 160, 8, 4);
    g.fill();
  }

  private drawChats() {
    const g = this.g;
    g.fillStyle = '#0b141a';
    g.fillRect(0, 0, W, H);
    this.header('Chats', this.signal === 0 ? 'Esperando conexión…' : `${this.chatOrder.length} conversaciones`);
    let y = 190;
    for (const id of this.chatOrder) {
      const c = this.chats[id];
      const last = c.messages[c.messages.length - 1];
      const hv = this.btn(0, y, W, 120, () => this.setView({ kind: 'chat', id }));
      if (hv) {
        g.fillStyle = '#1f2c34';
        g.fillRect(0, y, W, 120);
      }
      g.fillStyle = c.color;
      g.beginPath();
      g.arc(70, y + 60, 40, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#e9edef';
      g.font = `600 30px ${FONT}`;
      g.textAlign = 'center';
      g.fillText(c.icon, 70, y + 71);
      g.textAlign = 'left';
      g.font = `600 28px ${FONT}`;
      g.fillText(c.name, 130, y + 50);
      g.font = `400 23px ${FONT}`;
      g.fillStyle = '#8696a0';
      const body = last?.kind === 'location' ? '📍 Ubicación' : last?.kind === 'photo' ? '📷 Foto' : last?.text;
      const preview = c.typing ? 'escribiendo…' : last ? `${last.me ? 'Vos' : last.from}: ${body}` : '';
      g.fillText(preview.length > 30 ? preview.slice(0, 29) + '…' : preview, 130, y + 88);
      g.textAlign = 'right';
      g.font = `400 20px ${FONT}`;
      g.fillStyle = c.unread ? '#25d366' : '#8696a0';
      g.fillText(last?.time ?? '', W - 30, y + 48);
      if (c.unread) {
        g.fillStyle = '#25d366';
        g.beginPath();
        g.arc(W - 48, y + 82, 18, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#0b141a';
        g.font = `600 20px ${FONT}`;
        g.textAlign = 'center';
        g.fillText(String(c.unread), W - 48, y + 89);
      }
      g.fillStyle = '#1f2c34';
      g.fillRect(130, y + 119, W - 130, 1);
      y += 120;
    }
  }

  private drawChat(c: Chat) {
    const g = this.g;
    g.fillStyle = '#0b141a';
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.025)';
    for (let y = 0; y < H; y += 46) for (let x = (y / 46) % 2 ? 0 : 23; x < W; x += 46) g.fillRect(x, y, 4, 4);
    const sub = this.signal === 0 ? 'Esperando conexión…' : c.typing ? `${c.typing} está escribiendo…` : c.members;
    this.header(c.name, sub, { color: c.color, icon: c.icon });

    // footer: opciones de respuesta o barra de texto
    let bottom: number;
    if (c.options) {
      const oh = 88;
      const gap = 12;
      const total = c.options.length * (oh + gap) + 50;
      let y = H - total;
      g.fillStyle = '#111b21';
      g.fillRect(0, y - 20, W, H - y + 20);
      y += 10;
      c.options.forEach((o, i) => {
        const hv = this.btn(30, y, W - 60, oh, () => this.onOption?.(c.id, i));
        g.fillStyle = hv ? '#00a884' : '#202c33';
        this.rr(30, y, W - 60, oh, 22);
        g.fill();
        g.strokeStyle = '#00a884';
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = hv ? '#0b141a' : '#e9edef';
        g.font = `500 27px ${FONT}`;
        g.textAlign = 'center';
        g.fillText(`${i + 1} · ${o}`, W / 2, y + oh / 2 + 10);
        y += oh + gap;
      });
      g.fillStyle = '#8696a0';
      g.font = `400 20px ${FONT}`;
      g.fillText('Tocá una respuesta (o 1-2-3)', W / 2, y + 14);
      bottom = H - total - 30;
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

    // Las burbujas más antiguas se recortan antes de la cabecera y el pie.
    const top = 170;
    g.save();
    g.beginPath();
    g.rect(0, top, W, bottom - top);
    g.clip();
    const maxW = W * 0.7;
    let y = bottom;
    for (let i = c.messages.length - 1; i >= 0 && y > top; i--) {
      const m = c.messages[i];
      const showName = !m.me && c.id === 'grupo' && (i === 0 || c.messages[i - 1].from !== m.from);
      if (m.kind === 'location') {
        const h = 210;
        y -= h + 10;
        const x = W - maxW - 24;
        g.fillStyle = '#005c4b';
        this.rr(x, y, maxW, h, 18);
        g.fill();
        g.fillStyle = '#1d2b22';
        this.rr(x + 8, y + 8, maxW - 16, 130, 12);
        g.fill();
        g.strokeStyle = '#3d4f43';
        g.lineWidth = 6;
        for (let k = 0; k < 4; k++) {
          g.beginPath();
          g.moveTo(x + 8, y + 30 + k * 30);
          g.lineTo(x + maxW - 8, y + 20 + k * 34);
          g.stroke();
        }
        g.fillStyle = '#ff4d4d';
        g.beginPath();
        g.arc(x + maxW / 2, y + 72, 12, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#e9edef';
        g.font = `600 24px ${FONT}`;
        g.textAlign = 'left';
        g.fillText('📍 Ubicación en tiempo real', x + 18, y + 172);
        g.fillStyle = 'rgba(233,237,239,0.6)';
        g.font = `400 18px ${FONT}`;
        g.textAlign = 'right';
        g.fillText(`${m.time}  ${m.pending ? '🕓' : '✓✓'}`, x + maxW - 16, y + h - 10);
        continue;
      }
      if (m.kind === 'photo' && m.img) {
        const iw = maxW - 16;
        const ih = (iw * m.img.height) / m.img.width;
        const h = ih + 52;
        y -= h + 10;
        const x = m.me ? W - maxW - 24 : 24;
        g.fillStyle = m.me ? '#005c4b' : '#202c33';
        this.rr(x, y, maxW, h, 18);
        g.fill();
        g.save();
        this.rr(x + 8, y + 8, iw, ih, 12);
        g.clip();
        g.drawImage(m.img, x + 8, y + 8, iw, ih);
        g.restore();
        g.fillStyle = 'rgba(233,237,239,0.6)';
        g.font = `400 18px ${FONT}`;
        g.textAlign = 'right';
        g.fillText(m.time + (m.me ? '  ✓✓' : ''), x + maxW - 16, y + h - 14);
        continue;
      }
      g.font = `400 28px ${FONT}`;
      const lines = this.wrap(m.text, maxW - 40);
      const lineH = 36;
      const h = 22 + lines.length * lineH + 26 + (showName ? 32 : 0);
      const textW = Math.max(...lines.map((l) => g.measureText(l).width), 90);
      g.font = `600 24px ${FONT}`;
      const nameW = showName ? g.measureText(m.from).width : 0;
      const bw = Math.min(maxW, Math.max(textW, nameW) + 40 + 60);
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
      g.fillText(m.time + (m.me ? (m.pending ? '  🕓' : '  ✓✓') : ''), x + bw - 16, y + h - 12);
    }
    g.restore();
  }

  private photo(i: number) {
    if (!this.photoCache[i]) {
      const c = document.createElement('canvas');
      c.width = c.height = 400;
      PHOTOS[i].draw(c.getContext('2d')!, 400);
      this.photoCache[i] = c;
    }
    return this.photoCache[i];
  }

  private drawPhotos() {
    const g = this.g;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    this.header('Fotos', `${PHOTOS.length} fotos`);
    const s = (W - 8) / 3;
    PHOTOS.forEach((_, i) => {
      const x = (i % 3) * (s + 4);
      const y = 180 + Math.floor(i / 3) * (s + 4);
      const hv = this.btn(x, y, s, s, () => this.setView({ kind: 'photo', i }));
      g.drawImage(this.photo(i), x, y, s, s);
      if (hv) {
        g.strokeStyle = '#fff';
        g.lineWidth = 4;
        g.strokeRect(x + 2, y + 2, s - 4, s - 4);
      }
    });
  }

  private drawPhoto(i: number) {
    const g = this.g;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    this.header(PHOTOS[i].title, PHOTOS[i].date);
    g.drawImage(this.photo(i), 0, 330, W, W);
  }

  private drawMaps() {
    const g = this.g;
    g.fillStyle = '#e7e3da';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#d3cec2';
    for (let i = 0; i < 12; i++) g.fillRect(0, 200 + i * 90, W, 14);
    for (let i = 0; i < 6; i++) g.fillRect(i * 100, 170, 14, H);
    this.header('Mapas', this.signal === 0 ? 'Sin conexión' : 'Buscando tu ubicación…');
    const t = performance.now() / 1000;
    g.fillStyle = 'rgba(47,111,214,0.25)';
    g.beginPath();
    g.arc(W / 2, H / 2, 60 + Math.sin(t * 3) * 14, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2f6fd6';
    g.beginPath();
    g.arc(W / 2, H / 2, 18, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#222';
    g.font = `400 24px ${FONT}`;
    g.textAlign = 'center';
    g.fillText(this.signal === 0 ? 'No se pudo cargar el mapa' : 'Ubicación aproximada', W / 2, H / 2 + 90);
  }

  private drawSettings() {
    const g = this.g;
    g.fillStyle = '#0b141a';
    g.fillRect(0, 0, W, H);
    this.header('Ajustes', '');
    const rows: [string, string, (() => void)?][] = [
      ['Linterna', this.flashlight ? 'Encendida' : 'Apagada', () => (this.flashlight = !this.flashlight)],
      ['Modo avión', 'Desactivado'],
      ['Wi-Fi', 'Sin redes disponibles'],
      ['Datos móviles', this.signal === 0 ? 'Sin servicio' : '4G'],
      ['Ubicación en tiempo real', this.sharingLocation ? 'Compartiendo con 1 grupo' : 'Desactivada'],
      ['Batería', `${this.battery}%`],
    ];
    let y = 200;
    for (const [name, value, act] of rows) {
      const hv = act ? this.btn(0, y, W, 100, act) : false;
      if (hv) {
        g.fillStyle = '#1f2c34';
        g.fillRect(0, y, W, 100);
      }
      g.fillStyle = '#e9edef';
      g.font = `500 28px ${FONT}`;
      g.textAlign = 'left';
      g.fillText(name, 36, y + 45);
      g.fillStyle = name === 'Linterna' && this.flashlight ? '#25d366' : '#8696a0';
      g.font = `400 22px ${FONT}`;
      g.fillText(value, 36, y + 78);
      if (act) {
        const on = this.flashlight;
        g.fillStyle = on ? '#00a884' : '#3b4a54';
        this.rr(W - 120, y + 32, 80, 40, 20);
        g.fill();
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(on ? W - 60 : W - 100, y + 52, 16, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#1f2c34';
      g.fillRect(36, y + 99, W - 36, 1);
      y += 100;
    }
  }

  /** caminando: la linterna ocupa la pantalla; arriba, la última notificación */
  private drawTorch() {
    const g = this.g;
    const on = this.lamp;
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, on ? '#2a3140' : '#14121e');
    grad.addColorStop(1, on ? '#10141c' : '#05040a');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    this.statusBar();
    g.textAlign = 'center';
    g.fillStyle = '#e9edef';
    g.font = `200 110px ${FONT}`;
    g.fillText(this.clock, W / 2, 210);
    const n = this.notification;
    if (n) {
      g.fillStyle = 'rgba(60,60,72,0.9)';
      this.rr(26, 250, W - 52, 150, 26);
      g.fill();
      g.textAlign = 'left';
      g.fillStyle = '#fff';
      g.font = `600 26px ${FONT}`;
      g.fillText(this.chats[n.chatId].name, 50, 300);
      g.font = `400 25px ${FONT}`;
      g.fillStyle = '#d0d0d8';
      const lines = this.wrap(`${n.from}: ${n.text}`, W - 110);
      lines.slice(0, 2).forEach((l, i) => g.fillText(l, 50, 340 + i * 32));
      g.textAlign = 'center';
    }
    // botón grande de la linterna
    const cx = W / 2;
    const cy = 700;
    if (on) {
      const halo = g.createRadialGradient(cx, cy, 60, cx, cy, 240);
      halo.addColorStop(0, 'rgba(255,255,255,0.35)');
      halo.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = halo;
      g.fillRect(0, cy - 260, W, 520);
    }
    g.fillStyle = on ? '#f4f6ff' : 'rgba(255,255,255,0.16)';
    g.beginPath();
    g.arc(cx, cy, 120, 0, Math.PI * 2);
    g.fill();
    // ícono: linterna (cabeza ancha, cuerpo y botón)
    g.fillStyle = on ? '#1b2230' : '#e9edef';
    g.beginPath();
    g.moveTo(cx - 42, cy - 70);
    g.lineTo(cx + 42, cy - 70);
    g.lineTo(cx + 26, cy - 30);
    g.lineTo(cx - 26, cy - 30);
    g.closePath();
    g.fill();
    this.rr(cx - 24, cy - 26, 48, 100, 10);
    g.fill();
    g.fillStyle = on ? '#f4f6ff' : '#2a2838';
    this.rr(cx - 7, cy - 4, 14, 26, 6);
    g.fill();
    g.fillStyle = '#e9edef';
    g.font = `500 34px ${FONT}`;
    g.fillText(on ? 'Linterna encendida' : 'Linterna', cx, cy + 190);
    g.fillStyle = '#8696a0';
    g.font = `400 26px ${FONT}`;
    g.fillText(`${this.battery}% de batería · F`, cx, cy + 232);
  }

  private drawCursor() {
    const g = this.g;
    const { x, y } = this.cursor;
    const over = !!this.buttonAt(x, y);
    g.fillStyle = over ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.18)';
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, y, over ? 26 : 22, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  private drawMicro() {
    const g = this.g;
    for (let i = 0; i < 3; i++) {
      const y = Math.random() * H;
      const h = 6 + Math.random() * 30;
      g.drawImage(this.canvas, 0, y, W, h, (Math.random() - 0.5) * 24, y, W, h);
    }
    g.fillStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < H; y += 8) g.fillRect(0, y, W, 2);
  }

  private drawGlitch(k: number) {
    const g = this.g;
    for (let i = 0; i < 18 * k; i++) {
      const y = Math.random() * H;
      const h = 4 + Math.random() * 60;
      g.drawImage(this.canvas, 0, y, W, h, (Math.random() - 0.5) * 160 * k, y, W, h);
    }
    for (let i = 0; i < 6 * k; i++) {
      g.fillStyle = ['rgba(255,0,60,0.35)', 'rgba(0,255,200,0.3)', 'rgba(255,255,255,0.5)'][i % 3];
      g.fillRect(0, Math.random() * H, W, 2 + Math.random() * 10);
    }
    for (let i = 0; i < 2200 * k; i++) {
      const v = Math.floor(Math.random() * 255);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(Math.random() * W, Math.random() * H, 3, 3);
    }
  }
}
