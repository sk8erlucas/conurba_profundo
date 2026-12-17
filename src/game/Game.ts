import * as THREE from 'three';
import { Input } from './input';
import { COUNTRY_JOIN_OVERLAP, RoadPath } from './path';
import { World } from './world';
import { Car, WINDOW_LABELS } from './car';
import { Phone } from './phone';
import { GPS } from './gps';
import { AudioSys } from './audio';
import { Post } from './post';
import { Story, HITCH_S } from './story';
import { Walker } from './walk';
import { Rain } from './rain';
import { Home, HOME } from './home';
import { Country } from './country';
import { TireKit } from './tirekit';
import { screen, hint, hintAction, fade, aiming, updateSubtitle, showHelp } from '../ui/store';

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
/** ?steps=8 simula varios pasos por cuadro (para capturas en un navegador sin GPU) */
const STEPS = Math.max(1, Number(params.get('steps') ?? 1));
/** ?auto juega solo: agarra el celular, contesta, maneja y frena junto al tipo */
const AUTO = params.has('auto');

/** resolución máxima (en pantallas retina, 2x cuesta 4 veces más y casi no se nota con grano y niebla) */
const MAX_PR = Number(params.get('pr') ?? 1.5);
/** resolución mínima a la que baja si la compu no da abasto */
const MIN_PR = 0.7;

/** sensibilidad del dedo sobre la pantalla del celular */
const FINGER = 1.5;

export class RendererUnavailableError extends Error {}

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
  /** escena 8: la llegada al country */
  country: Country;
  private fogNear = new THREE.Color(0x0b0705);
  private fogIn = new THREE.Color(0x0e1320);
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
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    } catch (error) {
      throw new RendererUnavailableError('No se pudo iniciar WebGL', { cause: error });
    }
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

    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 450);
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
    this.country = new Country(this.scene);
    this.gps = new GPS(this.path, this.country.path.length);
    this.car.setScreenTexture(this.gps.texture);
    this.post = new Post(this.renderer, this.scene, this.camera);
    this.walker = new Walker(this.scene);
    this.walker.onStep = () => this.audio.step();
    this.home = new Home(this.scene);
    this.world.addLamps(this.home.lamps);
    this.world.addLamps(this.country.lamps);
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
    car.windowSwitches.forEach((control, i) => this.interactables.push({
      object: control,
      hint: () => this.mode === 'car' ? `${car.windowsDown[i] ? 'Subir' : 'Bajar'} ventanilla ${WINDOW_LABELS[i]}` : null,
      click: () => {
        car.windowsDown[i] = !car.windowsDown[i];
        audio.windowMotor(control.getWorldPosition(new THREE.Vector3()), car.windowsDown[i]);
      },
    }));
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
    this.audio.init(this.world.hums, this.world.fires.map((f) => f.lightPos));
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

  setVolume(value: number) {
    this.audio.setVolume(value);
    this.gps.volume = THREE.MathUtils.clamp(value, 0, 1);
    // La voz del navegador no pasa por Web Audio; la próxima indicación usa el volumen nuevo.
    window.speechSynthesis?.cancel();
  }

  setBrightness(value: number) {
    this.renderer.toneMappingExposure = THREE.MathUtils.clamp(value, 0.7, 1.7);
  }

  end() {
    screen.value = 'end';
    this.input.unlock();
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
    // el celular va en el bolsillo (F lo saca con la linterna, C para leer)
    this.phone.stow(true);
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
    this.country.show();
    this.world.setPoolSize(5);
    car.setPath(this.country.path, this.country.path.length - 2);
    car.parked = home.park;
    this.gps.setPath(this.country.path, 47);
    this.gps.arrived = true;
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

  /**
   * escena 8: el auto aparece afuera del country, sobre la tierra, mirando el portón.
   * Se maneja (W) por la avenida y la calle hasta la entrada de casa.
   */
  arriveCountry(continuous = false) {
    const { car, walker, home, audio, country, gps } = this;
    home.show();
    country.show();
    this.world.setPoolSize(5);
    const speed = car.speed;
    car.setPath(country.path, continuous ? Math.max(0, car.s - (this.path.length - COUNTRY_JOIN_OVERLAP)) : 2);
    if (continuous) car.speed = speed;
    car.flat = 0;
    car.lift = 0;
    car.doorTarget = 0;
    if (!continuous) {
      car.lookYaw = 0;
      car.lookPitch = -0.05;
    }
    car.maxSpeed = 6;
    if (!continuous && !car.headlightsOn) car.toggleHeadlights();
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
    const [h, m] = gps.clock.split(':').map(Number);
    gps.setPath(country.path, continuous ? h * 60 + m : 44);
    this.story.lockDrive = false;
  }

  /** se sienta frente a la notebook: la vista se acerca a la pantalla y el mouse mueve el cursor */
  sitDown() {
    const { seat } = this.home;
    this.walker.sit(seat.pos, seat.yaw, seat.pitch, seat.eye);
    // el celular queda en el bolsillo
    if (this.walker.flashOn) this.walker.toggleFlashlight();
    this.phone.stow(true);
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
    this.audio.init(this.world.hums, this.world.fires.map((f) => f.lightPos));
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
        if (params.has('flash')) {
          this.phone.setLamp(this.walker.toggleFlashlight());
          this.phone.takeOut('low');
        }
      };
      place();
    }
    if (params.has('tirechange')) this.story.debugTire(params.get('tirechange') || 'trunk');
    if (params.has('look')) {
      // parado sobre la calle mirando algo (para capturas): &look=fire|fire1|fire2|nandu&d=metros
      const what = params.get('look') ?? 'fire';
      const target = what === 'nandu' ? this.world.nandu!.group.position : this.world.fires[Number(what.slice(4) || 0)].lightPos;
      const d = n('d') ?? 7;
      let best = 0;
      for (let s = 0; s < this.path.length; s += 1)
        if (this.path.pointAt(s).distanceTo(target) < this.path.pointAt(best).distanceTo(target)) best = s;
      this.car.s = Math.max(0, best - d - 6);
      this.story.lockDrive = true;
      this.story.state = 'end'; // sin eventos de la historia
      this.exitCar(0, () => null);
      const from = this.path.pointAt(Math.max(0, best - d));
      this.walker.body.position.copy(from);
      this.walker.yaw = Math.atan2(-(target.x - from.x), -(target.z - from.z));
      this.walker.pitch = n('pitch') ?? -0.05;
    }
    if (params.has('country')) {
      // llegando al country (&country=metros del recorrido)
      this.story.debugCountry();
      if (params.get('country')) this.car.s = Number(params.get('country'));
    }
    if (params.has('at')) {
      // parado a pie en el country (para capturas): &country&at=x,z (relativo a la casa)&yaw&pitch
      const [x, z] = params.get('at')!.split(',').map(Number);
      this.story.lockDrive = true;
      this.exitCar(n('yaw') ?? 0, () => null);
      this.walker.body.position.set(HOME.x + x, 0, HOME.z + z);
      this.walker.yaw = n('yaw') ?? 0;
      this.walker.pitch = n('pitch') ?? -0.1;
    }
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
    if (this.started && !this.paused) for (let i = 0; i < STEPS; i++) this.update(dt);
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
    updateSubtitle(dt);
    this.car.updateTrunk(dt);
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
    // (en el country hay faroles por todos lados: la luz que entra al auto, más suave)
    car.setStreetLight(Math.max(0, 1 - near / 13) * (1 - 0.75 * this.country.inside));
    story.update(dt);
    if (input.pressed.has('KeyH')) showHelp(story.getHelp());
    if (this.home.group.visible) this.home.update(dt);
    this.updateCountry(dt);
    this.updateRain(dt);
    // el ñandú brama cuando pasás por al lado (una vez)
    const nandu = world.nandu;
    if (nandu && !nandu.boomed && audio.started && nandu.group.position.distanceTo(car.group.position) < 15) {
      nandu.boomed = true;
      audio.nanduBoom(nandu.group.position.clone().setY(1.4));
    }
    audio.setDrive(Math.min(1, Math.abs(car.speed) / 9), car.throttle);
    audio.updateListener(this.camera);

    if (usingPhone) {
      hintAction.value = null;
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
    let action: 'click' | 'hold' | null = null;
    let holding = false;
    for (const hit of hits) {
      const it = hit.object.userData.interactable as Interactable | undefined;
      if (!it) continue;
      const h = it.hint(hit);
      if (h) {
        text = h;
        action = it.hold && h.includes('mantené') ? 'hold' : 'click';
        if (this.input.clicked) it.click(hit);
        if (it.hold && this.input.held) {
          it.hold(dt);
          holding = true;
        }
        break;
      }
    }
    if (!holding) this.story.tireRelease();
    hint.value = text;
    hintAction.value = action;
  }

  /** adentro del country: menos niebla, más luz, y el mundo de afuera se calla */
  private updateCountry(dt: number) {
    const { country } = this;
    if (!country.group.visible) return;
    const viewer = this.camera.getWorldPosition(this.v1);
    country.update(dt, viewer, this.car.s);
    const k = country.inside;
    const fog = this.scene.fog as THREE.FogExp2;
    fog.density = THREE.MathUtils.lerp(0.032, 0.02, k);
    fog.color.copy(this.fogNear).lerp(this.fogIn, k);
    this.rain.hemiBase = THREE.MathUtils.lerp(0.35, 0.5, k);
    if (Math.abs(k - this.ambK) > 0.02) {
      this.ambK = k;
      this.audio.setAmbience(1 - k);
    }
  }
  private ambK = 0;

  /** lluvia: gotas, piso mojado y el sonido según dónde estés */
  private updateRain(dt: number) {
    const { rain, audio, world } = this;
    rain.update(dt, this.time, this.camera, this.car.group);
    world.setWet(rain.wet);
    const where = this.mode === 'car' ? 'car' : this.home.group.visible && this.home.inside(this.walker.body.position) ? 'in' : 'out';
    audio.setRain(rain.intensity, where, this.mode === 'car' ? this.car.windowOpen : 0);
  }

  /** afuera del auto: caminar, linterna y el resto del mundo sigue andando */
  private updateWalk(dt: number) {
    const { car, input, phone, gps, world, audio, story, walker, home } = this;
    const desk = this.mode === 'desk';
    aiming.value = !desk;
    car.update(dt, input, true, false, false);
    if (desk) {
      hintAction.value = null;
      this.deskControls();
    }
    else {
      walker.colliders = home.group.visible ? [...car.colliders(), ...home.colliders()] : car.colliders();
      walker.update(dt, input);
      if (input.pressed.has('KeyF')) {
        // la linterna es la del celular: prenderla lo saca del bolsillo, apagarla lo guarda
        audio.click();
        const on = walker.toggleFlashlight();
        phone.setLamp(on);
        if (on && phone.state === 'pocket') phone.takeOut('low');
        else if (!on && phone.state === 'low') phone.stow();
      }
      const readKey = input.pressed.has('KeyC') || (input.rightClicked && phone.state === 'read');
      if (readKey && story.phoneFree) {
        audio.click();
        if (phone.state === 'read') {
          if (walker.flashOn) phone.takeOut('low');
          else phone.stow();
        } else phone.takeOut('read');
      }
      this.interact(2.2, dt);
      if (!hint.value && phone.state === 'read') hint.value = 'C: guardar el celular';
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
    if (input.pressed.has('KeyH')) showHelp(story.getHelp());
    if (home.group.visible) home.update(dt);
    this.updateCountry(dt);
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

  private diego: THREE.Group | null = null;
  /** Diego agachado (el jugador no tiene cuerpo: solo aparece en la foto) */
  private diegoBody() {
    if (this.diego) return this.diego;
    const g = new THREE.Group();
    const jacket = new THREE.MeshStandardMaterial({ color: 0x1b2230, roughness: 0.85 });
    const jeans = new THREE.MeshStandardMaterial({ color: 0x252c3a, roughness: 0.9 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xb08468, roughness: 0.7 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x14100d, roughness: 0.9 });
    const part = (geo: THREE.BufferGeometry, mat: THREE.Material, pos: number[], rot: number[] = [0, 0, 0]) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.fromArray(pos);
      m.rotation.fromArray(rot as [number, number, number]);
      m.castShadow = true;
      g.add(m);
      return m;
    };
    // agachado, mirando hacia -z (la rueda): muslos para adelante, espalda inclinada
    for (const x of [-0.13, 0.13]) {
      part(new THREE.CapsuleGeometry(0.085, 0.38, 4, 8), jeans, [x, 0.5, -0.18], [Math.PI / 2 - 0.25, 0, 0]);
      part(new THREE.CapsuleGeometry(0.07, 0.36, 4, 8), jeans, [x, 0.25, -0.38], [0.15, 0, 0]);
      part(new THREE.BoxGeometry(0.11, 0.08, 0.26), hair, [x, 0.04, -0.42]);
    }
    part(new THREE.CapsuleGeometry(0.2, 0.42, 4, 10), jacket, [0, 0.82, -0.05], [-0.55, 0, 0]);
    part(new THREE.SphereGeometry(0.115, 12, 10), skin, [0, 1.13, -0.26]);
    part(new THREE.SphereGeometry(0.12, 12, 10), hair, [0, 1.17, -0.22]);
    for (const x of [-0.24, 0.24]) {
      part(new THREE.CapsuleGeometry(0.06, 0.42, 4, 8), jacket, [x, 0.78, -0.32], [-1.1, 0, x > 0 ? -0.2 : 0.2]);
      part(new THREE.SphereGeometry(0.05, 8, 6), skin, [x * 0.8, 0.62, -0.55]);
    }
    g.visible = false;
    this.scene.add(g);
    return (this.diego = g);
  }

  /**
   * La foto que "Vos" manda al grupo: Diego agachado cambiando la rueda, sacada desde atrás, con flash.
   * Se renderiza la escena desde una cámara a 3 m de su espalda.
   */
  takePhoto(tire: THREE.Vector3) {
    const W = 360;
    const H = 270;
    const { walker, world, phone } = this;
    const me = walker.body.position;
    // Diego, agachado al lado de la rueda, mirándola
    const away = me.clone().sub(tire).setY(0);
    if (away.lengthSq() < 0.01) away.set(1, 0, 0);
    away.normalize();
    const diego = this.diegoBody();
    diego.position.copy(tire).addScaledVector(away, 0.75).setY(0);
    diego.rotation.y = Math.atan2(away.x, away.z);
    diego.visible = true;
    // la cámara: atrás de él, en diagonal hacia la cola del auto (sobre la calle, no adentro de un patio)
    const back = this.path.tangentAt(this.car.s).setY(0).normalize().negate();
    const from = away.clone().multiplyScalar(0.75).addScaledVector(back, 0.66).normalize();
    const cam = new THREE.PerspectiveCamera(58, W / H, 0.05, 120);
    cam.position.copy(diego.position).addScaledVector(from, 2.4).setY(1.5);
    cam.lookAt(diego.position.x - from.x * 0.2, 0.7, diego.position.z - from.z * 0.2);
    // el flash: se usa una de las luces reales del pool (agregar una luz recompila los shaders)
    const flash = world.pool[2];
    const saved = { pos: flash.position.clone(), color: flash.color.clone(), i: flash.intensity };
    flash.position.copy(cam.position);
    flash.color.setHex(0xf4f6ff);
    flash.intensity = 26;
    const phoneVis = phone.group.visible;
    phone.group.visible = false;
    const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType });
    const fogDensity = (this.scene.fog as THREE.FogExp2).density;
    (this.scene.fog as THREE.FogExp2).density = fogDensity * 0.8;
    this.renderer.setRenderTarget(rt);
    this.renderer.render(this.scene, cam);
    this.renderer.setRenderTarget(null);
    (this.scene.fog as THREE.FogExp2).density = fogDensity;
    const px = new Float32Array(W * H * 4);
    this.renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
    rt.dispose();
    flash.position.copy(saved.pos);
    flash.color.copy(saved.color);
    flash.intensity = saved.i;
    phone.group.visible = phoneVis;
    diego.visible = false;
    // revelado: exposición, curva tipo celular de noche, grano y viñeta
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!;
    const img = g.createImageData(W, H);
    const aces = (x: number) => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = ((H - 1 - y) * W + x) * 4; // WebGL lee de abajo para arriba
        const o = (y * W + x) * 4;
        const dx = x / W - 0.5;
        const dy = y / H - 0.5;
        const vig = 1 - (dx * dx + dy * dy) * 1.3;
        const noise = (Math.random() - 0.5) * 0.06;
        for (let k = 0; k < 3; k++) {
          const lin = aces(px[i + k] * 2.2 * vig);
          img.data[o + k] = Math.max(0, Math.min(255, (Math.pow(lin, 1 / 2.2) + noise) * 255));
        }
        img.data[o + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    return c;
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
    else if (story.state === 'drive' || story.state === 'passenger' || story.state === 'returning' || story.state === 'country') input.keys.add('KeyW');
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
