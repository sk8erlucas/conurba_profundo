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
import { Walker } from './walk';
import { Rain } from './rain';
import { Home } from './home';
import { TireKit } from './tirekit';
import { screen, hint, fade, aiming } from '../ui/store';

export interface Interactable {
  object: THREE.Object3D;
  hint: (hit: THREE.Intersection) => string | null;
  click: (hit: THREE.Intersection) => void;
  /** mantener el click apuntando (cada frame, con dt) */
  hold?: (dt: number) => void;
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
  walker: Walker;
  rain: Rain;
  /** la casa de Diego (el final) */
  home: Home;
  /** escena 3: herramientas y zonas para cambiar la rueda */
  kit: TireKit;
  /** 'car' = sentado manejando · 'walk' = a pie · 'desk' = sentado frente a la notebook */
  mode: 'car' | 'walk' | 'desk' = 'car';
  private fovTarget = 72;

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
    const hemi = new THREE.HemisphereLight(0x1c2236, 0x0a0806, 0.35);
    this.scene.add(hemi);

    this.input = new Input(this.renderer.domElement, (l) => this.onLock(l));
    this.world = new World(this.scene, this.path);
    this.car = new Car(this.camera, this.path);
    this.scene.add(this.car.group);
    this.phone = new Phone(this.car.phoneRest, this.camera);
    this.kit = new TireKit(this.car.group, this.car.flatTireLocal);
    this.gps = new GPS(this.path);
    this.car.setScreenTexture(this.gps.texture);
    this.post = new Post(this.renderer, this.scene, this.camera);
    this.walker = new Walker(this.scene);
    this.walker.onStep = () => this.audio.step();
    this.home = new Home(this.scene);
    this.world.addLamps(this.home.lamps);
    this.rain = new Rain(this.scene, hemi);
    // adentro del auto y de la casa no llueve
    this.rain.setDry(0, this.car.group, new THREE.Vector3(-0.5, -1, -2.7), new THREE.Vector3(1.3, 1.62, 2.7));
    this.rain.setDry(1, this.home.group, this.home.dryMin, this.home.dryMax);
    const rainParam = params.get('rain');
    if (rainParam !== null) this.rain.target = this.rain.intensity = Number(rainParam || 0.8);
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

    if (DEBUG) {
      (window as any).game = this; // para probar desde la consola
      this.applyDebug();
    }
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
      object: car.doorHandle,
      hint: () => (this.story.state === 'stranded' || this.story.state === 'arrived' ? 'Bajarse' : null),
      click: () => {
        audio.click();
        this.story.getOut();
      },
    });
    for (const [zone, object] of [
      ['trunk', this.kit.trunkZone],
      ['tire', this.kit.tireZone],
      ['door', this.kit.doorZone],
    ] as const) {
      this.interactables.push({
        object,
        hint: () => (this.mode === 'walk' ? this.story.tireHint(zone) : null),
        click: () => this.story.tireClick(zone),
        hold: zone === 'tire' ? (dt) => this.story.tireHold(dt) : undefined,
      });
    }
    this.interactables.push({
      object: car.hornHub,
      hint: () => 'Bocina',
      click: () => audio.horn(),
    });
    this.interactables.push({
      object: this.home.door,
      hint: () => (this.story.state === 'home_out' && this.home.doorTarget === 0 ? 'Entrar' : null),
      click: () => this.story.openFront(),
    });
    this.interactables.push({
      object: this.home.desk,
      hint: () => (this.story.state === 'home_in' ? 'Sentarse a jugar' : null),
      click: () => {
        audio.click();
        this.story.sit();
      },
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

  /** fundido a negro (1) o de vuelta a la imagen (0) */
  fadeTo(target: number, speed = 0.5) {
    this.fadeTarget = target;
    this.fadeSpeed = speed;
  }

  /**
   * baja del auto: la cámara pasa al que camina, parado al lado de la puerta abierta.
   * Sin argumentos: varado en el descampado (mirando hacia atrás del auto, sin alejarse).
   */
  exitCar(yaw?: number, bounds?: (p: THREE.Vector3) => THREE.Vector3 | null) {
    const { car, walker, path } = this;
    car.group.updateMatrixWorld(true);
    const pos = car.group.localToWorld(new THREE.Vector3(-1.05, 0, -0.45));
    walker.enter(this.camera, pos, yaw ?? car.yaw + Math.PI + 0.3, -0.15);
    walker.colliders = car.colliders();
    this.mode = 'walk';
    // el celular se baja en la mano (con la linterna a mano)
    this.phone.holdLow();
    if (bounds) {
      walker.bounds = bounds;
      return;
    }
    // no alejarse: a menos de 6 m de la calle y 16 m del auto
    const carPos = car.group.position.clone();
    walker.bounds = (p) => {
      const off = p.clone().sub(carPos).setY(0);
      let out: THREE.Vector3 | null = null;
      if (off.length() > 16) out = carPos.clone().add(off.setLength(16));
      const q = out ?? p;
      if (path.distToRoad(q) > 6) out = this.walkPrev.clone();
      if (out) this.story.tooFar();
      else this.walkPrev.copy(p);
      return out;
    };
    this.walkPrev.copy(walker.body.position);
  }

  /** vuelve a subirse al auto (después de cambiar la rueda) */
  enterCar() {
    const { car, walker, phone, audio } = this;
    walker.leave();
    car.head.add(this.camera);
    this.camera.position.set(0, 0, 0);
    this.camera.rotation.set(0, 0, 0);
    car.lookYaw = 0;
    car.lookPitch = -0.05;
    this.mode = 'car';
    phone.putDown();
    audio.outside = false;
  }

  /** llegada a casa: el auto estacionado en la entrada, sano, y la cámara de vuelta al volante */
  arriveHome() {
    const { car, walker, home, audio } = this;
    home.show();
    car.parked = home.park;
    car.flat = 0;
    car.speed = 0;
    car.doorTarget = 0;
    car.lookYaw = 0;
    car.lookPitch = -0.05;
    // llega con el motor en marcha pero ya estacionado: faros apagados (contra la pared encandilan)
    if (car.headlightsOn) car.toggleHeadlights();
    this.story.lockDrive = true;
    if (this.mode !== 'car') {
      walker.leave();
      this.phone.group.visible = true;
      this.phone.putDown();
      car.head.add(this.camera);
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
      this.mode = 'car';
    }
    audio.outside = false;
    this.gps.setMode('normal');
  }

  /** se sienta frente a la notebook: la vista se acerca a la pantalla y el mouse mueve el cursor */
  sitDown() {
    const { seat } = this.home;
    this.walker.sit(seat.pos, seat.yaw, seat.pitch, seat.eye);
    // el celular queda en el escritorio
    if (this.walker.flashOn) this.walker.toggleFlashlight();
    this.phone.setLamp(false);
    this.phone.group.visible = false;
    this.mode = 'desk';
    this.fovTarget = 36;
  }
  private walkPrev = new THREE.Vector3();

  /** ¿el jugador está mirando `target` (a menos de `dist` m)? */
  lookingAt(target: THREE.Vector3, dist = 3, dot = 0.9) {
    const c = this.camera.getWorldPosition(this.v1);
    const d = this.v2.copy(target).sub(c);
    if (d.length() > dist) return false;
    return this.camera.getWorldDirection(this.v3).dot(d.normalize()) > dot;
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
    if (params.has('stranded')) this.story.debugStranded();
    if (params.has('out')) {
      // directo afuera, al lado del auto (para probar caminar)
      this.story.debugOut();
    }
    if (params.has('tire')) {
      // parado frente a la rueda reventada (para capturas): &tire=distancia
      const d = Number(params.get('tire') || 2);
      const place = () => {
        if (this.mode !== 'walk') return void setTimeout(place, 200);
        this.car.group.updateMatrixWorld(true);
        const t = this.car.group.localToWorld(this.car.flatTireLocal.clone());
        const from = this.car.group.localToWorld(this.car.flatTireLocal.clone().add(new THREE.Vector3(d, 0, d * 0.35)));
        this.walker.body.position.copy(from).setY(0);
        this.walker.yaw = Math.atan2(-(t.x - from.x), -(t.z - from.z));
        this.walker.pitch = n('pitch') ?? -0.45;
        if (params.has('flash')) this.phone.setLamp(this.walker.toggleFlashlight());
      };
      place();
    }
    if (params.has('tirechange')) this.story.debugTire(params.get('tirechange') || 'trunk');
    if (params.has('home')) this.story.debugHome();
    if (params.has('house')) this.story.debugHouse();
    if (params.has('desk')) this.story.debugDesk();
    // la pantalla del Age abierta (&age) o cargando (&age=loading)
    if (params.has('age')) this.home.laptop.view = params.get('age') === 'loading' ? 'loading' : 'age';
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
    if (this.frame % 2 === 0 && this.mode === 'car') this.car.renderMirror(this.renderer, this.scene);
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
    if (this.mode !== 'car') return this.updateWalk(dt);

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
    if (this.home.group.visible) this.home.update(dt);
    this.updateRain(dt);
    audio.setDrive(Math.min(1, Math.abs(car.speed) / 9), car.throttle);
    audio.updateListener(this.camera);

    if (usingPhone) {
      this.phoneControls();
      input.endFrame();
      return;
    }

    this.interact(1.6, dt);
    input.endFrame();
  }

  /** interacción: rayo desde el centro de la pantalla */
  private interact(far: number, dt = 0) {
    this.raycaster.setFromCamera(this.center, this.camera);
    this.raycaster.far = far;
    const hits = this.raycaster.intersectObjects(
      this.interactables.map((i) => i.object),
      true,
    );
    let text = '';
    let holding = false;
    const hit = hits[0];
    const it = hit?.object.userData.interactable as Interactable | undefined;
    if (hit && it) {
      const h = it.hint(hit);
      if (h) {
        text = h;
        if (this.input.clicked) it.click(hit);
        if (it.hold && this.input.held) {
          it.hold(dt);
          holding = true;
        }
      }
    }
    if (!holding) this.story.tireRelease();
    hint.value = text;
  }

  /** lluvia: gotas, piso mojado y el sonido según dónde estés */
  private updateRain(dt: number) {
    const { rain, audio, world } = this;
    rain.update(dt, this.time, this.camera, this.car.group);
    world.setWet(rain.wet);
    const where = this.mode === 'car' ? 'car' : this.home.group.visible && this.home.inside(this.walker.body.position) ? 'in' : 'out';
    audio.setRain(rain.intensity, where);
  }

  /** afuera del auto: caminar, linterna y el resto del mundo sigue andando */
  private updateWalk(dt: number) {
    const { car, input, phone, gps, world, audio, story, walker, home } = this;
    const desk = this.mode === 'desk';
    aiming.value = !desk;
    car.update(dt, input, true, false, false);
    if (desk) this.deskControls();
    else {
      walker.colliders = home.group.visible ? [...car.colliders(), ...home.colliders()] : car.colliders();
      walker.update(dt, input);
      if (input.pressed.has('KeyF')) {
        audio.click();
        phone.setLamp(walker.toggleFlashlight());
      }
      this.interact(2.2, dt);
    }
    // acercar la vista a la pantalla al sentarse
    if (Math.abs(this.camera.fov - this.fovTarget) > 0.05) {
      this.camera.fov += (this.fovTarget - this.camera.fov) * Math.min(1, dt * 2.5);
      this.camera.updateProjectionMatrix();
    }
    if (phone.update(dt)) audio.buzz();
    gps.update(dt, car.s, 0, car.yaw);
    world.update(dt, this.time, walker.body.position);
    story.update(dt);
    if (home.group.visible) home.update(dt);
    this.updateRain(dt);
    audio.setDrive(0, 0);
    audio.updateListener(this.camera);
    input.endFrame();
  }

  /** sentado frente a la notebook: el mouse mueve el cursor */
  private deskControls() {
    const { input, home, story, audio } = this;
    const lap = home.laptop;
    lap.moveCursor(input.mouseDX * FINGER, input.mouseDY * FINGER);
    if (input.clicked) {
      audio.click();
      story.onLaptopClick(lap.click());
    }
    hint.value = lap.view !== 'desktop' ? '' : lap.overAge && lap.ageEnabled ? 'Click: abrir' : 'Mouse: mover el cursor · Click: abrir';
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
