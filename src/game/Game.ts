import * as THREE from 'three';
import { Input } from './input';
import { RoadPath } from './path';
import { World } from './world';
import { Car } from './car';
import { Phone } from './phone';
import { GPS } from './gps';
import { AudioSys } from './audio';
import { Post } from './post';
import { Story, HITCH_S } from './story';
import { screen, hint, fade, aiming } from '../ui/store';

export interface Interactable {
  object: THREE.Object3D;
  hint: (hit: THREE.Intersection) => string | null;
  click: (hit: THREE.Intersection) => void;
}

const params = new URLSearchParams(location.search);
/** ?debug arranca sin pantalla de título ni pointer lock (para capturas) */
export const DEBUG = params.has('debug');

/** ?speed=3 acelera el tiempo (para probar la historia entera) */
const SPEED = Number(params.get('speed') ?? 1);
/** ?auto juega solo: agarra el celular, contesta, maneja y frena junto al tipo */
const AUTO = params.has('auto');

/** resolución máxima (en pantallas retina, 2x cuesta 4 veces más y casi no se nota con grano y niebla) */
const MAX_PR = Number(params.get('pr') ?? 1.5);
/** resolución mínima a la que baja si la compu no da abasto */
const MIN_PR = 0.7;

/** sensibilidad del dedo sobre la pantalla del celular */
const FINGER = 1.5;

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  input: Input;
  path = new RoadPath();
  world: World;
  car: Car;
  phone: Phone;
  gps: GPS;
  audio = new AudioSys();
  post: Post;
  story: Story;

  private timer = new THREE.Timer();
  private started = false;
  private paused = false;
  private time = 0;
  private fadeTarget = 1;
  private fadeSpeed = 0.5;
  private interactables: Interactable[] = [];
  private raycaster = new THREE.Raycaster();
  private center = new THREE.Vector2();
  private frame = 0;
  private pixelRatio = 1;
  private maxPixelRatio = 1;
  private frameEma = 1 / 60;
  private resT = 0;

  constructor(container: HTMLElement) {
    // sin antialias del canvas: el MSAA lo hace el post-proceso (ver post.ts)
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.pixelRatio = this.maxPixelRatio = Math.min(devicePixelRatio, MAX_PR);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = Number(params.get('exp') ?? 1.1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // las sombras se recalculan una vez por frame (no también para el espejo)
    this.renderer.shadowMap.autoUpdate = false;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.01, 450);
    this.scene.background = new THREE.Color(0x020203);
    this.scene.fog = new THREE.FogExp2(0x0b0705, 0.032);
    this.scene.add(new THREE.HemisphereLight(0x1c2236, 0x0a0806, 0.35));

    this.input = new Input(this.renderer.domElement, (l) => this.onLock(l));
    this.world = new World(this.scene, this.path);
    this.car = new Car(this.camera, this.path);
    this.scene.add(this.car.group);
    this.phone = new Phone(this.car.phoneRest, this.camera);
    this.gps = new GPS(this.path);
    this.car.setScreenTexture(this.gps.texture);
    this.post = new Post(this.renderer, this.scene, this.camera);
    this.story = new Story(this);
    // interior real del auto (si falla, queda el hecho con cajas)
    this.car.loadInterior().catch((e) => console.warn('No cargó el auto', e));
    this.registerInteractables();

    addEventListener('resize', () => {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(innerWidth, innerHeight);
      this.post.setSize(innerWidth, innerHeight);
    });

    if (DEBUG) this.applyDebug();
    if (params.has('bench')) {
      // mide cuánto tarda un cuadro (update + espejo + render), sin depender de requestAnimationFrame
      const N = 40;
      const run = async () => {
        while (!this.car.modelLoaded) await new Promise((r) => setTimeout(r, 100));
        await new Promise((r) => setTimeout(r, 1500));
        const times: number[] = [];
        for (let i = 0; i < N + 5; i++) {
          const t0 = performance.now();
          this.update(1 / 60);
          this.car.renderMirror(this.renderer, this.scene);
          this.renderer.shadowMap.needsUpdate = true;
          this.post.render(this.time);
          (this.renderer.getContext() as WebGL2RenderingContext).finish();
          if (i >= 5) times.push(performance.now() - t0);
          await new Promise((r) => setTimeout(r, 0));
        }
        times.sort((a, b) => a - b);
        const avg = times.reduce((a, b) => a + b, 0) / times.length;
        console.log(`[bench] avg ${avg.toFixed(1)} ms · p50 ${times[N >> 1].toFixed(1)} ms · drawCalls ${this.renderer.info.render.calls} · tris ${this.renderer.info.render.triangles} · pr ${this.renderer.getPixelRatio()}`);
      };
      run();
      return;
    }
    if (AUTO) {
      // simulación sin render (rápida, sirve en Chrome headless con tiempo virtual)
      setInterval(() => this.update((1 / 60) * SPEED), 16);
      return;
    }
    this.loop();
  }

  private registerInteractables() {
    const { phone, car, gps, audio } = this;
    this.interactables.push({
      object: phone.group,
      hint: () => (phone.state === 'rest' ? 'Agarrar celular' : null),
      click: () => {
        if (phone.state !== 'rest') return;
        audio.click();
        phone.pickUp();
      },
    });
    this.interactables.push({
      object: car.screen,
      hint: () => (gps.mode === 'broken' ? 'Tocar pantalla' : 'Repetir indicación'),
      click: () => {
        audio.click();
        gps.repeat();
      },
    });
    this.interactables.push({
      object: car.headlightKnob,
      hint: () => (car.headlightsOn ? 'Apagar luces' : 'Prender luces'),
      click: () => {
        audio.click();
        car.toggleHeadlights();
      },
    });
    this.interactables.push({
      object: car.radioKnob,
      hint: () => (audio.radioOn ? 'Apagar radio' : 'Prender radio'),
      click: () => {
        audio.click();
        audio.toggleRadio();
      },
    });
    this.interactables.push({
      object: car.hornHub,
      hint: () => 'Bocina',
      click: () => audio.horn(),
    });
    for (const it of this.interactables) it.object.traverse((o) => (o.userData.interactable = it));
  }

  start() {
    this.audio.init(this.world.hums);
    this.started = true;
    screen.value = 'playing';
    this.fadeTarget = 0;
    this.fadeSpeed = 0.4;
    this.input.lock();
    this.story.begin();
  }

  resume() {
    this.input.lock();
  }

  end() {
    this.fadeTarget = 1;
    this.fadeSpeed = 0.35;
    setTimeout(() => {
      screen.value = 'end';
      this.input.unlock();
    }, 3000);
  }

  private onLock(locked: boolean) {
    if (!this.started) return;
    if (!locked && screen.value === 'playing') {
      this.paused = true;
      screen.value = 'paused';
      this.audio.ctx?.suspend();
      window.speechSynthesis?.pause();
    } else if (locked && this.paused) {
      this.paused = false;
      screen.value = 'playing';
      this.audio.ctx?.resume();
      window.speechSynthesis?.resume();
    }
  }

  private applyDebug() {
    this.audio.init(this.world.hums);
    this.started = true;
    screen.value = 'playing';
    fade.value = 0;
    this.fadeTarget = 0;
    this.story.begin();
    const n = (k: string) => (params.has(k) ? Number(params.get(k)) : undefined);
    if (params.has('green')) this.story.skipToDrive();
    if (params.has('mirror')) {
      // el tipo recién aparecido, visto solo por el espejo
      this.story.debugMirror();
      this.car.s = HITCH_S + 14;
    }
    if (params.has('loop')) {
      this.story.debugLoop();
      this.car.s = HITCH_S - 22;
    }
    if (params.has('passenger')) {
      this.story.debugPassenger();
      this.car.s = HITCH_S + 5;
    }
    if (params.has('figure')) this.world.figure.visible = true;
    if (params.has('seated')) {
      this.story.skipToDrive();
      this.story.hitch.board();
      if (params.get('seated') === 'lean') this.story.hitch.setPose('lean');
    }
    // ver la imagen completa de la cámara del espejo
    if (params.has('mirrorcam')) (this.post.composer.passes[0] as any).camera = this.car.mirrorCam;
    if (params.has('mirrorfov')) {
      this.car.mirrorCam.fov = Number(params.get('mirrorfov'));
      this.car.mirrorCam.updateProjectionMatrix();
    }
    const s = n('s');
    if (s !== undefined) this.car.s = s;
    this.car.lookYaw = n('yaw') ?? 0;
    this.car.lookPitch = n('pitch') ?? -0.05;
    if (params.has('phone')) {
      this.story.state = 'chat';
      const c = this.phone.chats.grupo;
      c.messages.push(
        { from: 'Luchex', text: 'diego estas para jugar?', time: '23:12' },
        { from: 'santi_ago', text: 'dale que armamos 3v3', time: '23:12' },
        { from: 'Gripal', text: 'yo voy con francos, no me rompan las bolas', time: '23:12' },
        { from: 'Paul_ok', text: 'el teacher siempre llega tarde jajaja', time: '23:12' },
      );
      this.phone.notification = { chatId: 'grupo', from: 'Luchex', text: '', count: 1 };
      this.phone.pickUp(true);
      this.phone.setOptions('grupo', ['Estoy en un rato', 'Llego en 20, armen', 'Voy manejando, ahora les escribo']);
      const v = params.get('phone');
      if (v === 'home' || v === 'photos' || v === 'settings' || v === 'chats') {
        this.phone.back();
        if (v !== 'chats') this.phone.back();
        if (v === 'photos') this.phone.view = { kind: 'photos' };
        if (v === 'settings') this.phone.view = { kind: 'settings' };
      }
      const cx = n('cx');
      const cy = n('cy');
      if (cx !== undefined && cy !== undefined) this.phone.cursor.set(cx, cy);
    }
  }

  private loop = () => {
    requestAnimationFrame(this.loop);
    this.timer.update();
    const raw = this.timer.getDelta();
    const dt = Math.min(raw, 0.05) * SPEED;
    this.frame++;
    // en pausa no hace falta dibujar a 60 cuadros por segundo
    if (this.paused && this.frame % 6 !== 0) return;
    if (!this.paused) this.adaptResolution(raw);
    if (this.started && !this.paused) this.update(dt);
    else if (!this.started) {
      // pantalla de título: la cámara mira despacito
      this.time += dt;
      this.car.lookYaw = Math.sin(this.time * 0.15) * 0.25;
      this.car.update(0, this.input, true, false, false);
      this.world.update(dt, this.time, this.car.group.position);
      this.gps.update(dt, this.car.s, 0, this.car.yaw);
      this.phone.update(dt);
    }
    const f = fade.value;
    if (f !== this.fadeTarget) {
      const step = dt * this.fadeSpeed;
      fade.value = f < this.fadeTarget ? Math.min(this.fadeTarget, f + step) : Math.max(this.fadeTarget, f - step);
    }
    // espejo retrovisor primero (con las sombras del frame anterior), después la imagen.
    // A 30 cuadros por segundo alcanza y ahorra un render completo de la escena cada dos cuadros.
    if (this.frame % 2 === 0) this.car.renderMirror(this.renderer, this.scene);
    this.renderer.shadowMap.needsUpdate = true;
    this.post.render(this.time);
  };

  /**
   * Resolución adaptable: si los cuadros tardan mucho, baja un poco la resolución;
   * si sobra, la vuelve a subir (nunca por encima del máximo).
   */
  private adaptResolution(raw: number) {
    if (raw <= 0 || raw > 0.25) return; // saltos por cambio de pestaña
    this.frameEma += (raw - this.frameEma) * 0.05;
    this.resT += raw;
    if (this.resT < 2) return;
    this.resT = 0;
    let pr = this.pixelRatio;
    if (this.frameEma > 1 / 45 && pr > MIN_PR) pr = Math.max(MIN_PR, pr - 0.15);
    else if (this.frameEma < 1 / 57 && pr < this.maxPixelRatio) pr = Math.min(this.maxPixelRatio, pr + 0.1);
    if (pr !== this.pixelRatio) {
      this.pixelRatio = pr;
      this.renderer.setPixelRatio(pr);
      this.post.setPixelRatio(pr);
    }
  }

  private update(dt: number) {
    this.time += dt;
    const { car, input, phone, gps, world, audio, story } = this;

    // con el celular en la mano: no se maneja y la vista queda fija
    if (AUTO) this.autoPlay();
    const usingPhone = phone.inHand;
    aiming.value = !usingPhone;
    const lurched = car.update(dt, input, story.blocked, !usingPhone, !usingPhone && !story.lockDrive);
    if (lurched) story.onLurch();
    if (phone.update(dt)) audio.buzz();
    phone.clock = gps.clock;
    gps.update(dt, car.s, car.speed, car.yaw);
    world.update(dt, this.time, car.group.position);
    let near = Infinity;
    for (const l of world.lamps) if (l.on) near = Math.min(near, l.pos.distanceTo(car.group.position));
    car.setStreetLight(Math.max(0, 1 - near / 13));
    story.update(dt);
    audio.setDrive(Math.min(1, Math.abs(car.speed) / 9), car.throttle);
    audio.updateListener(this.camera);

    if (usingPhone) {
      this.phoneControls();
      input.endFrame();
      return;
    }

    // interacción: rayo desde el centro de la pantalla
    this.raycaster.setFromCamera(this.center, this.camera);
    this.raycaster.far = 1.6;
    const hits = this.raycaster.intersectObjects(
      this.interactables.map((i) => i.object),
      true,
    );
    let text = '';
    const hit = hits[0];
    const it = hit?.object.userData.interactable as Interactable | undefined;
    if (hit && it) {
      const h = it.hint(hit);
      if (h) {
        text = h;
        if (input.clicked) it.click(hit);
      }
    }
    if (!text && phone.notification && phone.state === 'rest') text = '';
    hint.value = text;
    input.endFrame();
  }

  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private v3 = new THREE.Vector3();
  /** ¿el jugador está mirando el espejo retrovisor? */
  lookingAtMirror() {
    const c = this.camera.getWorldPosition(this.v1);
    const m = this.car.mirrorWorld(this.v2).sub(c).normalize();
    return this.camera.getWorldDirection(this.v3).dot(m) > 0.985;
  }

  private autoLog = '';
  private autoFrames = 0;
  private autoPlay() {
    const { phone, story, car, input } = this;
    const st = `${story.state}|loops:${(story as any).loops}|s:${Math.round(car.s / 10) * 10}|gps:${this.gps.mode}|signal:${phone.signal}|done:${(story as any).dialogueDone}|len:${Math.round(this.path.length)}`;
    this.autoFrames++;
    if (this.autoFrames % 600 === 0) console.log('[auto] frame', this.autoFrames, 't', this.time.toFixed(1));
    if (st !== this.autoLog) console.log('[auto]', (this.autoLog = st));
    if (story.state === 'chat') {
      if (phone.state === 'rest' && phone.notification) phone.pickUp();
      const c = phone.chats.grupo;
      if (phone.isViewing('grupo') && c.options) phone.pressOption(0);
      return;
    }
    if (phone.inHand && phone.state === 'hand') phone.putDown();
    const loops = (story as any).loops as number;
    const wantStop = loops >= 1 && story.state === 'drive' && car.s > 120 && car.s < HITCH_S;
    if (story.state === 'red' && car.s < this.path.stopS - 0.1) input.keys.add('KeyW');
    else if (story.state === 'red') input.keys.delete('KeyW');
    else if (wantStop || story.state === 'boarding') input.keys.delete('KeyW');
    else if (story.state === 'drive' || story.state === 'passenger') input.keys.add('KeyW');
  }

  /** el mouse mueve el dedo sobre la pantalla del celular */
  private phoneControls() {
    const { phone, input, audio } = this;
    if (input.rightClicked) {
      phone.putDown();
      hint.value = '';
      return;
    }
    if (phone.state !== 'hand') return;
    phone.moveCursor(input.mouseDX * FINGER, input.mouseDY * FINGER);
    if (input.clicked && phone.tap()) audio.click();
    if (input.pressed.has('Backspace') && phone.back()) audio.click();
    for (const [k, i] of [
      ['Digit1', 0],
      ['Digit2', 1],
      ['Digit3', 2],
      ['Numpad1', 0],
      ['Numpad2', 1],
      ['Numpad3', 2],
    ] as const)
      if (input.pressed.has(k)) phone.pressOption(i);
    hint.value = 'Click: tocar · Backspace: atrás · Click derecho: guardar';
  }
}
