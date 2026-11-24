import * as THREE from 'three';
import { Input } from './input';
import { RoadPath } from './path';
import { World } from './world';
import { Car } from './car';
import { Phone } from './phone';
import { GPS } from './gps';
import { AudioSys } from './audio';
import { Post } from './post';
import { Scene1 } from './scene1';
import { screen, hint, fade } from '../ui/store';

export interface Interactable {
  object: THREE.Object3D;
  hint: (hit: THREE.Intersection) => string | null;
  click: (hit: THREE.Intersection) => void;
  hover?: (hit: THREE.Intersection | null) => void;
}

const params = new URLSearchParams(location.search);
/** ?debug arranca sin pantalla de título ni pointer lock (para capturas) */
export const DEBUG = params.has('debug');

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
  scene1: Scene1;

  private timer = new THREE.Timer();
  private started = false;
  private paused = false;
  private time = 0;
  private fadeTarget = 1;
  private fadeSpeed = 0.5;
  private interactables: Interactable[] = [];
  private raycaster = new THREE.Raycaster();
  private selAccum = 0;
  private center = new THREE.Vector2();

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = Number(params.get('exp') ?? 1.1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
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
    this.scene1 = new Scene1(this);
    this.registerInteractables();

    addEventListener('resize', () => {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(innerWidth, innerHeight);
      this.post.setSize(innerWidth, innerHeight);
    });

    if (DEBUG) this.applyDebug();
    this.loop();
  }

  private registerInteractables() {
    const { phone, car, gps, audio } = this;
    this.interactables.push({
      object: phone.group,
      hint: (hit) => {
        if (phone.state === 'rest') return 'Agarrar celular';
        if (phone.state === 'hand') return phone.hitOption(hit.uv) >= 0 ? 'Responder' : null;
        return null;
      },
      click: (hit) => {
        if (phone.state === 'rest') {
          phone.pickUp();
          this.scene1.onPhonePicked();
          return;
        }
        const i = phone.hitOption(hit.uv);
        if (i >= 0) this.scene1.onChoose(i);
      },
    });
    this.interactables.push({
      object: car.screen,
      hint: () => 'Repetir indicación',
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
    this.scene1.begin();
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
    this.started = true;
    screen.value = 'playing';
    fade.value = 0;
    this.fadeTarget = 0;
    this.scene1.begin();
    const n = (k: string) => (params.has(k) ? Number(params.get(k)) : undefined);
    if (params.has('green')) this.scene1.skipToDrive();
    const s = n('s');
    if (s !== undefined) this.car.s = s;
    this.car.lookYaw = n('yaw') ?? 0;
    this.car.lookPitch = n('pitch') ?? -0.05;
    if (params.has('figure')) this.world.figure.visible = true;
    if (params.has('phone')) {
      this.phone.mode = 'chat';
      this.phone.messages = [
        { from: 'Luchex', text: 'diego estas para jugar?', time: '23:12' },
        { from: 'santi_ago', text: 'dale que armamos 3v3', time: '23:12' },
        { from: '加斯顿', text: '你们什么时候开始？', time: '23:12' },
        { from: 'Gripal', text: 'traducí gastón', time: '23:12' },
      ];
      this.phone.setOptions(['Estoy en un rato', 'Llego en 20, armen', 'Voy manejando, ahora les escribo']);
      this.phone.pickUp(true);
    }
  }

  private loop = () => {
    requestAnimationFrame(this.loop);
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    if (this.started && !this.paused) this.update(dt);
    else if (!this.started) {
      // pantalla de título: la cámara mira despacito
      this.time += dt;
      this.car.lookYaw = Math.sin(this.time * 0.15) * 0.25;
      this.car.update(0, this.input, true, false);
      this.world.update(dt, this.time, this.car.group.position);
      this.gps.update(dt, this.car.s, 0, this.car.yaw);
      this.phone.update(dt);
    }
    // fundido
    const f = fade.value;
    if (f !== this.fadeTarget) {
      const step = dt * this.fadeSpeed;
      fade.value = f < this.fadeTarget ? Math.min(this.fadeTarget, f + step) : Math.max(this.fadeTarget, f - step);
    }
    this.post.render(this.time);
  };

  private update(dt: number) {
    this.time += dt;
    const { car, input, phone, gps, world, audio, scene1 } = this;

    const choosing = phone.state === 'hand' && !!phone.options;
    const lurched = car.update(dt, input, scene1.blocked, !choosing);
    if (lurched) scene1.onLurch();
    if (phone.update(dt)) audio.buzz();
    phone.clock = gps.clock;
    gps.update(dt, car.s, car.speed, car.yaw);
    world.update(dt, this.time, car.group.position);
    scene1.update(dt);
    audio.setDrive(Math.min(1, Math.abs(car.speed) / 9), car.throttle);
    audio.updateListener(this.camera);

    // click derecho: guardar celular
    if (input.rightClicked && phone.inHand) {
      phone.putDown();
      scene1.onPhoneDown();
    }

    // elegir respuesta en el celular: sin cursor (pointer lock), así que se elige
    // moviendo el mouse arriba/abajo, con la rueda, flechas o 1-2-3; click/Enter envía
    if (choosing) {
      this.selAccum += input.mouseDY;
      if (Math.abs(this.selAccum) > 55) {
        phone.moveSelection(Math.sign(this.selAccum));
        this.selAccum = 0;
        audio.click();
      }
      if (input.wheel) {
        phone.moveSelection(input.wheel);
        audio.click();
      }
      if (input.pressed.has('ArrowDown')) phone.moveSelection(1);
      if (input.pressed.has('ArrowUp')) phone.moveSelection(-1);
      for (const [k, i] of [
        ['Digit1', 0],
        ['Digit2', 1],
        ['Digit3', 2],
        ['Numpad1', 0],
        ['Numpad2', 1],
        ['Numpad3', 2],
      ] as const)
        if (input.pressed.has(k)) phone.setHover(i);
      const send = input.clicked || input.pressed.has('Enter') || input.pressed.has('Space') || input.pressed.has('NumpadEnter');
      const digit = ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].some((k) => input.pressed.has(k));
      if ((send || digit) && phone.hover >= 0) scene1.onChoose(phone.hover);
      hint.value = 'Elegí con el mouse · Click para enviar';
      input.endFrame();
      return;
    }
    this.selAccum = 0;

    // interacción: rayo desde el centro de la pantalla
    this.raycaster.setFromCamera(this.center, this.camera);
    this.raycaster.far = 1.6;
    const hits = this.raycaster.intersectObjects(
      this.interactables.map((i) => i.object),
      true,
    );
    let text = '';
    let hovered: Interactable | null = null;
    const hit = hits[0];
    if (hit) {
      const it = hit.object.userData.interactable as Interactable | undefined;
      if (it) {
        hovered = it;
        const h = it.hint(hit);
        if (h) {
          text = h;
          if (input.clicked) it.click(hit);
        }
      }
    }
    for (const it of this.interactables) it.hover?.(it === hovered ? hit : null);
    if (phone.state === 'hand' && !text) text = 'Click derecho: guardar celular';
    hint.value = text;

    input.endFrame();
  }
}
