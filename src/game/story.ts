import * as THREE from 'three';
import type { Game } from './Game';
import { say, progress } from '../ui/store';
import { LINES, type LineId } from './lines';
import { COUNTRY_JOIN_OVERLAP } from './path';
import { Hitchhiker } from './hitchhiker';

/** Esperas en tiempo de juego (se frenan con la pausa). */
class Sched {
  t = 0;
  private waits: { at: number; res: () => void }[] = [];
  private conds: { pred: () => boolean; res: (ok: boolean) => void; until: number }[] = [];
  wait(s: number) {
    return new Promise<void>((res) => this.waits.push({ at: this.t + s, res }));
  }
  /** espera a que se cumpla algo. Con timeout devuelve false si se venció */
  until(pred: () => boolean, timeout = Infinity) {
    if (pred()) return Promise.resolve(true);
    return new Promise<boolean>((res) => this.conds.push({ pred, res, until: this.t + timeout }));
  }
  update(dt: number) {
    this.t += dt;
    const due = this.waits.filter((w) => w.at <= this.t);
    this.waits = this.waits.filter((w) => w.at > this.t);
    due.forEach((w) => w.res());
    const keep: typeof this.conds = [];
    for (const c of this.conds) {
      if (c.pred()) c.res(true);
      else if (this.t >= c.until) c.res(false);
      else keep.push(c);
    }
    this.conds = keep;
  }
}

type State =
  | 'intro'
  | 'red'
  | 'chat'
  | 'drive'
  | 'boarding'
  | 'passenger'
  | 'end'
  | 'stranded'
  | 'outside'
  // escena 3: cambiar la rueda
  | 'tire'
  // escena 8: el country (se maneja hasta casa)
  | 'country'
  // final: llegar a casa
  | 'returning'
  | 'arrived'
  | 'home_out'
  | 'home_in'
  | 'desk'
  | 'final';

/** los pasos de cambiar la rueda */
type TireStep = 'trunk' | 'tools' | 'nuts' | 'jack' | 'swap' | 'climax' | 'locked' | 'done';

/** dónde está el tipo haciendo dedo y el bucle (metros sobre el camino) */
export const HITCH_S = 166;
const LOOP_END = 192;
const LOOP_BACK = 128;
const SIGNAL_LOST_S = 60;

const A1 = ['Estoy en un rato', 'Llego en 20, armen', 'Voy manejando, ahora les escribo'];
const A2 = ['Por la ruta, la de siempre', 'Corto por adentro del barrio', 'Ni idea, me lleva el GPS'];
/**
 * Lo que elegís se escribe bien… pero al mandarlo aparece OTRA cosa.
 * Es la gracia: el chat parece normal y los pibes contestan como si nada.
 */
const WRONG: Record<string, string> = {
  'Estoy en un rato': 'hoy no estoy',
  'Llego en 20, armen': 'no llego. no me esperen',
  'Voy manejando, ahora les escribo': 'no estoy manejando',
  'Por la ruta, la de siempre': 'por donde no hay vuelta',
  'Corto por adentro del barrio': 'me están llevando por adentro',
  'Ni idea, me lleva el GPS': 'no sé dónde estoy',
};

const RED_LINES: LineId[] = ['diego_rojo_1', 'diego_rojo_2', 'diego_rojo_3', 'diego_rojo_4'];

/**
 * Escena 1: semáforo en rojo + chat del grupo.
 * Escena 2: sin señal, el tipo en el espejo, el bucle y el viaje con él.
 */
export class Story {
  state: State = 'intro';
  hitch: Hitchhiker;
  /** sin manejar (subiéndose el tipo) */
  lockDrive = false;
  private sched = new Sched();
  private t = 0;
  private attempts = 0;
  private weirdDone = false;
  private nextBark = 6;
  /** recordatorio: si dejás el celular sin contestar, vuelve a sonar */
  private remindT = 0;
  private remindCount = 0;
  /** después del verde: ¿ya avanzó alguna vez? */
  private greenT = -1;
  private greenS = 0;
  private movedAfterGreen = false;
  private nextHonk = 0;
  private answer: ((chat: string, i: number) => void) | null = null;
  private signalLost = false;
  private sighted = false;
  private loops = 0;
  private dialogueDone = false;
  private staredLine = false;
  private stareT = 0;
  private wrongCount = 0;
  private driveChatDone = false;
  private vanished = false;
  /** escena 3: varado, esperando que te bajes */
  private strandedT = 0;
  private strandedHints = 0;
  private sawTire = false;
  private farLine = false;
  tireStep: TireStep = 'trunk';
  private holdK = 0;
  private holdTick = 0;
  private nuts = 0;
  private lockTries = 0;
  private busy = false;
  private tmpV = new THREE.Vector3();
  /** escena 8: el country */
  private cDone = new Set<string>();
  private cMoved = false;
  /** final */
  private homeT = 0;
  private homeHints = 0;
  private notasLine = false;

  constructor(private g: Game) {
    const p = g.path.pointAt(HITCH_S);
    const right = g.path.rightAt(HITCH_S);
    const pos = p.clone().addScaledVector(right, 4.1);
    const faceYaw = Math.atan2(-right.x, -right.z);
    this.hitch = new Hitchhiker(g.scene, pos, faceYaw, g.car.passengerSeat);
    this.hitch.onStep = (p) => g.audio.started && g.audio.step(p.clone().setY(0.1), 0.2);
    g.phone.onOption = (c, i) => this.answer?.(c, i);
  }

  get blocked() {
    return this.g.world.trafficLight.state !== 'green';
  }

  /** caminando: ¿se puede sacar o guardar el celular con C? */
  get phoneFree() {
    return this.state !== 'final';
  }

  /** Una pista a pedido, adaptada al momento de la historia. */
  getHelp() {
    const { phone, home } = this.g;
    const putDown = 'Guardá el celular con click derecho para manejar.';
    switch (this.state) {
      case 'intro':
      case 'red': return 'Esperá el semáforo. Podés mirar alrededor con el mouse.';
      case 'chat': return phone.isViewing('grupo')
        ? 'Leé el chat y elegí una respuesta con el mouse o las teclas 1, 2 y 3.'
        : phone.inHand ? 'Abrí el chat del grupo en el celular.' : 'Mirá a tu derecha, agarrá el celular y abrí el chat del grupo.';
      case 'drive':
        if (phone.inHand) return putDown;
        return this.loops > 0 ? 'La calle se repite. Probá frenar junto al hombre de traje.' : 'Mantené W para avanzar; el auto dobla solo.';
      case 'boarding': return 'Esperá a que el hombre se acerque al auto.';
      case 'returning':
      case 'passenger': return phone.inHand ? putDown : 'Seguí manejando con W.';
      case 'end': return 'Esperá un momento.';
      case 'stranded':
      case 'arrived': return 'Mirá a tu izquierda y hacé click en la manija para bajar.';
      case 'outside': return 'Rodeá el auto y mirá la rueda trasera derecha. F prende la linterna.';
      case 'tire':
        if (this.busy || this.tireStep === 'climax' || this.tireStep === 'done') return 'Esperá un momento.';
        if (this.tireStep === 'trunk') return 'Andá a la parte de atrás y abrí el baúl.';
        if (this.tireStep === 'tools') return 'Sacá el auxilio y la llave del baúl.';
        if (this.tireStep === 'locked') return 'Volvé a la puerta del conductor e intentá abrirla.';
        return 'Mirá la rueda trasera derecha y mantené apretado el click para continuar.';
      case 'country': return phone.inHand ? putDown : 'Seguí el camino hasta la entrada de casa con W.';
      case 'home_out': return home.doorTarget ? 'Cruzá la puerta para entrar a casa.' : 'Acercate a la puerta de casa y hacé click para abrirla.';
      case 'home_in': return 'Acercate al escritorio y hacé click para sentarte.';
      case 'desk': return home.laptop.ageEnabled ? 'Mové el cursor hasta el ícono del Age y hacé click.' : 'Leé el chat mientras esperás a los pibes.';
      case 'final': return 'Esperá un momento.';
    }
  }

  begin() {
    this.state = 'red';
    this.t = 0;
  }

  // ------------------------------------------------------------ helpers
  private wait(s: number) {
    return this.sched.wait(s);
  }

  /** subtítulo + voz (si existe public/voices/<id>.mp3) */
  private async line(id: LineId, after = 0.35) {
    const L = LINES[id];
    const { audio, gps } = this.g;
    const dur = await audio.voice(id, L.speaker === 'Tipo' ? 0.45 : 0);
    if (L.speaker === 'GPS' && dur === 0) {
      const m = gps.muted;
      gps.muted = false;
      gps.speak(L.text, true);
      gps.muted = m;
    }
    const secs = Math.max(dur + 0.4, 1.3 + L.text.length * 0.055);
    say(L.text, secs * 1000, L.speaker);
    await this.wait(secs + after);
  }

  /** mensaje del grupo: se escribe solo mientras lo estás leyendo */
  private async msg(from: string, text: string, typing = 1.2) {
    const { phone, audio } = this.g;
    const reading = await this.sched.until(() => phone.isViewing('grupo'), 3);
    if (reading) {
      phone.setTyping('grupo', from);
      await this.wait(typing);
      phone.setTyping('grupo', null);
    }
    this.notify(from, text);
    await this.sched.until(() => phone.isViewing('grupo'));
    await this.wait(0.55);
  }

  private async ask(opts: string[]) {
    const { phone, audio } = this.g;
    await this.sched.until(() => phone.isViewing('grupo'));
    phone.setOptions('grupo', opts);
    const i = await new Promise<number>((res) => {
      this.answer = (c, i) => {
        if (c !== 'grupo') return;
        this.answer = null;
        res(i);
      };
    });
    phone.setOptions('grupo', null);
    audio.click();
    return i;
  }

  private async send(text: string, kind: 'text' | 'location' = 'text') {
    const { phone, audio } = this.g;
    if (kind === 'text') {
      for (let i = 1; i <= text.length; i++) {
        phone.setDraft(text.slice(0, i));
        await this.wait(0.03 + Math.random() * 0.05);
      }
      await this.wait(0.35);
      phone.setDraft('');
    }
    const wrong = WRONG[text];
    if (wrong) {
      // sale otra cosa: un parpadeo apenas, nada de estática fuerte
      phone.flicker(0.18);
      audio.staticBurst(0.12, 0.05);
    }
    phone.sendMine('grupo', wrong ?? text, kind);
    audio.pop(true);
    await this.wait(0.9);
    if (wrong) {
      this.wrongCount++;
      if (this.wrongCount === 1) await this.line('diego_mensaje_1');
      else if (this.wrongCount === 2) await this.line('diego_mensaje_2');
    }
  }

  // ------------------------------------------------------------ eventos
  onLurch() {
    this.g.audio.thump();
    const id = RED_LINES[Math.min(this.attempts, RED_LINES.length - 1)];
    this.attempts++;
    if (this.attempts === 6 && !this.weirdDone) this.weird();
    else if (this.state === 'red' || this.state === 'chat') this.line(id, 0);
  }

  update(dt: number) {
    this.sched.update(dt);
    this.t += dt;
    const { phone, audio, car, path } = this.g;
    this.hitch.update(dt, this.g.mode === 'walk' ? this.g.walker.body.position : car.group.position, this.t);

    // perros a lo lejos, siempre
    this.nextBark -= dt;
    // (afuera, varado: silencio total, los perros se callan)
    // (en el country tampoco: ahí no se escucha nada)
    const quiet = ['stranded', 'outside', 'tire', 'returning', 'country', 'arrived', 'home_out', 'home_in', 'desk', 'final'].includes(this.state);
    if (this.nextBark <= 0 && audio.started && !quiet) {
      this.nextBark = 7 + Math.random() * 14;
      const a = Math.random() * Math.PI * 2;
      const d = 35 + Math.random() * 90;
      const p = car.group.position;
      audio.bark(new THREE.Vector3(p.x + Math.cos(a) * d, 0.5, p.z + Math.sin(a) * d));
    }

    // el celular insiste mientras el chat te está esperando y no lo tenés en la mano
    if (this.state === 'chat' && !phone.inHand) {
      this.remindT += dt;
      const every = this.remindCount === 0 ? 6 : 9;
      if (this.remindT > every) {
        this.remindT = 0;
        this.remindCount++;
        phone.ring();
        audio.notify();
        say(this.remindCount < 3 ? '(El celular vibra en el asiento de al lado)' : '(Mirá a la derecha y hacé click en el celular)', 3200);
      }
    } else this.remindT = 0;

    // verde: si no arrancás, te tocan bocina desde atrás y te dice qué apretar
    if (this.greenT >= 0 && !this.movedAfterGreen) {
      this.greenT += dt;
      if (car.s > this.greenS + 1.5) this.movedAfterGreen = true;
      else if (this.greenT > this.nextHonk) {
        this.nextHonk = this.greenT + 6;
        this.honkBehind();
        if (this.greenT > 3) say(phone.inHand ? 'Guardá el celular (click derecho) y apretá W para avanzar' : 'Apretá W para avanzar', 4500);
      }
    }

    if (this.state === 'red') {
      const stopped = car.s >= path.stopS - 0.3;
      if ((stopped && this.attempts >= 2 && this.t > 3) || this.t > 10 || phone.inHand) {
        this.state = 'chat';
        this.runChat();
      }
    }

    if (this.state === 'drive') {
      if (!this.signalLost && car.s > SIGNAL_LOST_S && this.driveChatDone) {
        this.signalLost = true;
        phone.setSignal(0);
        this.g.rain.target = 0.35;
        this.wait(1.5).then(() => this.line('diego_sin_senal'));
      }
      if (!this.sighted && car.s > HITCH_S + 3) {
        // aparece en el espejo: mirando para adelante no estaba
        this.sighted = true;
        this.hitch.standing.visible = true;
        audio.lowSting();
        this.g.rain.target = 0.5;
        this.wait(1.6).then(() => this.line('diego_espejo'));
      }
      if (this.sighted && car.s > LOOP_END) this.loop();
      if (this.loops >= 1 && Math.abs(car.speed) < 0.05 && car.s > HITCH_S - 16 && car.s < HITCH_S + 1.5) this.board();
    }

    if (this.state === 'passenger' && car.s >= path.punctureS - 35) {
      // Evita agotar el tramo mientras todavía habla el acompañante.
      car.maxSpeed = Math.max(0.4, Math.min(6, (path.punctureS - car.s) * 0.25));
    }
    if (this.state === 'passenger' && !this.vanished) {
      // si lo mirás mucho por el espejo…
      if (this.g.lookingAtMirror()) this.stareT += dt;
      if (!this.staredLine && this.stareT > 3) {
        this.staredLine = true;
        this.line('tipo_mira');
      }
    }

    if (this.state === 'stranded') {
      // si no encuentra la manija, una ayuda
      this.strandedT += dt;
      if (this.strandedT > 9 + this.strandedHints * 10 && this.strandedHints < 3) {
        this.strandedHints++;
        say('(La manija de la puerta está a tu izquierda, abajo)', 4000);
      }
    }
    if (this.state === 'outside') this.updateOutside();
    // la radio, sola, mientras estás afuera
    if ((this.state === 'outside' || this.state === 'tire') && audio.radioOn && Math.random() < dt * 0.25) audio.radioGlitch(0.3);
    if (this.state === 'returning' && car.s >= path.length - COUNTRY_JOIN_OVERLAP) {
      this.g.arriveCountry(true);
      this.enterCountry();
      this.g.gps.speak('Siga por Acceso Los Alerces.', true);
      this.line('diego_country', 0.4);
    }
    if (this.state === 'country') this.updateCountry(dt);
    if (this.state === 'arrived') {
      this.homeT += dt;
      if (this.homeT > 12 + this.homeHints * 12 && this.homeHints < 2) {
        this.homeHints++;
        say('(La manija de la puerta está a tu izquierda, abajo)', 4000);
      }
    }
    if (this.state === 'home_out' && this.g.home.inside(this.g.walker.body.position)) this.enterHouse();
    if (this.state === 'home_in') {
      this.homeT += dt;
      if (this.homeT > 14 + this.homeHints * 14 && this.homeHints < 2) {
        this.homeHints++;
        say('(La notebook está en el escritorio, al fondo a la izquierda)', 4500);
      }
    }

    if ((this.state === 'passenger' || this.state === 'drive') && this.dialogueDone && car.s >= path.punctureS) {
      this.state = 'end';
      this.tireBang();
    }
  }

  // ------------------------------------------------------------ escena 1
  private async runChat() {
    const { phone, audio, world } = this.g;
    phone.wake();
    this.notify('Luchex', 'diego estas para jugar?');
    this.wait(2.8).then(() => {
      if (!phone.inHand) this.line('diego_vibra');
    });
    await this.sched.until(() => phone.isViewing('grupo'));
    await this.wait(0.6);
    await this.msg('santi_ago', 'dale que armamos 3v3. el teacher siempre llega tarde jaja', 1.3);
    // solo dos respuestas en el semáforo: el resto de la charla pasa después, manejando
    const a1 = await this.ask(A1);
    await this.send(A1[a1]);
    await this.msg('Luchex', ['jajaja qué decís, si sos el que más quería jugar', 'jaja no seas mala leche, te esperamos', 'jajaja y entonces quién escribe?'][a1], 1.4);
    await this.msg('Luchex', 'dale gracioso. por dónde venís?', 1.1);
    const a2 = await this.ask(A2);
    await this.send(A2[a2]);
    await this.msg(
      'santi_ago',
      ['re poético el profe hoy jaja', 'quién te lleva? te pediste un remis? jaja', 'el GPS ese te va a meter en cualquier lado jaja'][a2],
      1.2,
    );
    phone.flicker(0.4);
    audio.staticBurst(0.25, 0.06);
    world.trafficLight.setBrightness(0.3);
    await this.wait(0.15);
    world.trafficLight.setBrightness(1);
    await this.wait(0.8);
    // verde
    world.trafficLight.set('green');
    this.state = 'drive';
    this.greenT = 0;
    this.greenS = this.g.car.s;
    this.nextHonk = 1.6; // un bocinazo de atrás avisa que está en verde
    await this.wait(2.4);
    await this.line('diego_verde');
    this.g.gps.enable();
    this.driveChat();
  }

  /**
   * Manejando, el grupo sigue escribiendo (no hace falta contestar).
   * Diego no sabe qué dicen hasta que agarra el celular: solo vibra en el asiento.
   * Si no los lee, quedan sin leer.
   */
  private async driveChat() {
    const { phone, audio } = this.g;
    await this.sched.until(() => this.movedAfterGreen);
    await this.wait(1.2);
    const feed: [string, string, number][] = [
      ['Paul_ok', 'cuando llegue el profe, como siempre', 2.2],
      ['Luchex', 'no leas manejando, te guardamos lugar', 2.4],
      ['santi_ago', 'che diego, tu ubicación te marca parado en el mismo lugar hace 20 minutos', 3.4],
      ['Gasoil', 'diego estás solo en el auto?', 2.2],
    ];
    for (const [from, text, gap] of feed) {
      this.notify(from, text);
      await this.wait(gap);
    }
    // empiezan a caer las primeras gotas
    this.g.rain.target = 0.2;
    phone.flicker(0.3);
    audio.staticBurst(0.15, 0.04);
    this.driveChatDone = true;
    // si lee lo de Gasoil (antes de que se suba el tipo), contesta en voz alta
    const read = await this.sched.until(() => this.state !== 'drive' || (phone.isViewing('grupo') && phone.chats.grupo.unread === 0));
    if (read && this.state === 'drive') {
      await this.wait(1.2);
      await this.line('diego_gasoil', 0);
    }
  }

  private lastBuzzHint = -99;
  /** mensaje del grupo: si no lo estás mirando, suena y vibra (y avisa que hay mensajes, sin decir qué) */
  private notify(from: string, text: string) {
    const { phone, audio, mode } = this.g;
    const viewing = phone.isViewing('grupo');
    phone.receive('grupo', from, text);
    if (viewing) return audio.pop();
    audio.notify();
    if (this.t - this.lastBuzzHint < 8 || this.state === 'chat') return;
    this.lastBuzzHint = this.t;
    if (mode === 'walk' && phone.state !== 'read') say('(Vibra el celular · C para mirarlo)', 3200);
    else if (mode === 'car' && !phone.inHand) say('(Vibra el celular: mensaje nuevo)', 2600);
  }

  /** bocinazo de un auto que nadie ve, desde atrás */
  private honkBehind() {
    const { car, audio, path } = this.g;
    const back = path.tangentAt(car.s).multiplyScalar(-9);
    audio.horn(car.group.position.clone().add(back).setY(0.8));
  }

  /** si insistís mucho con W: el farol parpadea y por un instante hay alguien abajo del semáforo */
  private async weird() {
    this.weirdDone = true;
    const { world, audio, post } = this.g;
    const lamp = world.cornerLamp;
    const seq: [boolean, boolean, number][] = [
      [false, false, 0.12],
      [true, false, 0.08],
      [false, false, 0.15],
      [true, true, 0.22],
      [false, false, 0.25],
      [true, false, 0.1],
      [false, false, 0.08],
      [true, false, 0],
    ];
    for (const [on, fig, dur] of seq) {
      lamp.on = on;
      world.figure.visible = fig;
      world.trafficLight.setBrightness(on ? 1 : 0.15);
      if (fig) {
        audio.sting();
        post.boost = 0.35;
      }
      await this.wait(dur);
      post.boost = 0;
    }
    world.figure.visible = false;
    await this.wait(0.8);
    this.line('diego_raro');
  }

  // ------------------------------------------------------------ escena 2
  /** las luces se cortan un instante y volvés al mismo tramo */
  private async loop() {
    const { world, car, post, audio, gps } = this.g;
    this.loops++;
    const n = this.loops;
    for (const l of world.lamps) l.on = false;
    const hl = car.headlightsOn;
    if (hl) car.toggleHeadlights();
    post.boost = 0.6;
    audio.staticBurst(0.4, 0.18);
    car.s = LOOP_BACK;
    this.hitch.setMirrorOnly(false); // ahora se lo ve también de frente
    await this.wait(0.35);
    for (const l of world.lamps) l.on = true;
    if (hl && !car.headlightsOn) car.toggleHeadlights();
    post.boost = 0;
    if (n === 1) {
      gps.recalc();
      await this.line('diego_loop_1');
    } else if (n === 2) {
      gps.setMode('broken');
      await this.line('diego_loop_2');
    } else if (n === 3) await this.line('diego_loop_3');
    else await this.line('gps_detengase');
  }

  private async board() {
    if (this.state !== 'drive') return;
    this.state = 'boarding';
    this.lockDrive = true;
    const { phone, audio, car, gps } = this.g;
    if (phone.inHand) phone.putDown();
    // camina sin apuro hasta la puerta de atrás del lado del acompañante.
    // Desde el asiento del conductor esa puerta no se ve: se lo ve pasar por la ventanilla
    // y después se escucha la puerta.
    await this.wait(0.8);
    // se larga en serio mientras él camina hacia el auto
    this.g.rain.target = 0.9;
    this.g.rain.flash();
    audio.thunder(2.2);
    car.group.updateMatrixWorld(true);
    const doorOut = car.group.localToWorld(new THREE.Vector3(1.95, 0, 0.9));
    const faceCar = Math.atan2(-Math.cos(car.yaw), Math.sin(car.yaw));
    await this.hitch.walk(doorOut, faceCar);
    await this.wait(0.5);
    const doorPos = car.group.localToWorld(new THREE.Vector3(1.3, 0.9, 0.9));
    audio.door(false, doorPos);
    car.shake = 0.5;
    await this.wait(0.9);
    this.hitch.board();
    car.shake = 0.9; // el auto se hunde un poco cuando se sienta
    await this.wait(0.7);
    audio.door(true, doorPos);
    car.shake = 1;
    await this.wait(1.6);
    await this.line('tipo_01');
    await this.line('diego_01');
    await this.line('tipo_02', 0.8);
    gps.setMode('never');
    await this.line('gps_nunca');
    await this.line('tipo_03');
    this.lockDrive = false;
    this.g.car.maxSpeed = 6; // con él atrás, nadie acelera
    this.state = 'passenger';
    await this.wait(2);
    await this.line('tipo_04');
    await this.line('diego_02');
    await this.line('tipo_05', 0.8);
    await this.line('tipo_06', 1.2);
    await this.line('tipo_07', 1.5);
    await this.vanishSequence();
    // vuelve la señal: entran los mensajes atrasados
    phone.setSignal(3);
    await this.wait(1.2);
    for (const [from, text, gap] of [
      ['Luchex', 'diego?', 1.4],
      ['santi_ago', 'te quedaste sin señal?', 1.6],
      ['Gasoil', 'diego, quién estaba con vos en el auto?', 2.2],
      ['Gripal', 'Gasoil qué decís', 1.4],
      ['Gasoil', 'en tu ubicación había dos puntitos. ahora hay uno solo.', 2.0],
      ['Gasoil', 'pero no es el tuyo.', 0],
    ] as const) {
      this.notify(from, text);
      await this.wait(gap);
    }
    await this.wait(3);
    this.dialogueDone = true;
  }

  /**
   * Lo terrorífico del acompañante: susurra, se asoma entre los asientos al lado de tu cara
   * (el asiento de atrás queda vacío en el espejo) y cuando lo mirás, desaparece.
   */
  private async vanishSequence() {
    const { audio, car, post, world } = this.g;
    // se mueve sin que lo veas: el espejo muestra el asiento vacío
    this.hitch.setPose('lean');
    await this.line('tipo_08', 0.2);
    // esperar a que gires la cabeza hacia él (o 7 segundos).
    // Cuando lo mirás no pasa nada raro: está ahí, quieto, demasiado cerca, mirándote.
    // Lo inquietante es el silencio.
    const looked = await this.sched.until(() => car.lookYaw < -0.95, 7);
    if (looked) {
      audio.lowSting();
      await this.wait(2.6);
    }
    // apagón
    for (const l of world.lamps) l.on = false;
    const hl = car.headlightsOn;
    if (hl) car.toggleHeadlights();
    audio.staticBurst(0.7, 0.25);
    post.boost = 0.9;
    this.g.rain.flash();
    audio.thunder(0.5, 1.2);
    this.hitch.vanish();
    this.vanished = true;
    await this.wait(0.7);
    for (const l of world.lamps) l.on = true;
    if (hl && !car.headlightsOn) car.toggleHeadlights();
    post.boost = 0;
    await this.wait(1.2);
    await this.line('diego_donde');
    await this.wait(0.6);
    await this.line('diego_puerta');
  }

  /** cliffhanger: revienta la rueda (arranque de la escena 3) */
  private async tireBang() {
    const { audio, car } = this.g;
    audio.tireBang();
    car.shake = 1.4;
    car.speed = 0;
    this.lockDrive = true;
    await this.wait(0.8);
    car.flat = 1;
    await this.line('diego_rueda', 0.6);
    await this.wait(1.2);
    await this.line('diego_bajar');
    this.state = 'stranded';
    this.strandedT = 0;
  }

  // ------------------------------------------------------------ escena 3
  /** click en la manija: se abre la puerta y bajás */
  async getOut() {
    if (this.state === 'arrived') return this.getOutHome();
    if (this.state !== 'stranded') return;
    this.state = 'outside';
    const { audio, car, phone } = this.g;
    await this.grabPhone();
    car.group.updateMatrixWorld(true);
    audio.door(false, car.doorPivot.localToWorld(new THREE.Vector3(0, 0.9, 1)));
    car.doorTarget = 1;
    await this.wait(0.45);
    this.g.fadeTo(1, 3);
    await this.wait(0.4);
    this.g.exitCar();
    audio.outside = true;
    this.g.fadeTo(0, 1.2);
    await this.wait(1.6);
    say('WASD: caminar · Shift: correr · F: linterna del celular · C: mirar el celular', 5500);
    await this.wait(2.5);
    await this.line('diego_afuera');
    // la radio del auto se prende sola: cumbia lenta y rota
    await this.wait(3.5);
    if (!audio.radioOn) audio.startRadio();
    audio.radioGlitch(0.6);
  }

  /** antes de bajarse agarra el celular del asiento y se lo guarda en el bolsillo (se ve) */
  private async grabPhone() {
    const { phone, audio } = this.g;
    if (phone.state === 'rest' || phone.state === 'down' || phone.inHand) {
      // mira hacia el asiento del acompañante, lo agarra y lo guarda
      if (!phone.inHand) await this.lookTo(-0.6, -0.5, 0.5);
      audio.click();
      phone.stow();
      await this.wait(1.1);
    }
    await this.lookTo(0.7, -0.15, 0.5);
  }

  /** gira la cabeza (en el auto) suavemente */
  private async lookTo(yaw: number, pitch: number, secs: number) {
    const { car } = this.g;
    const y0 = car.lookYaw;
    const p0 = car.lookPitch;
    const t0 = this.sched.t;
    for (;;) {
      const k = Math.min(1, (this.sched.t - t0) / secs);
      const e = k * k * (3 - 2 * k);
      car.lookYaw = y0 + (yaw - y0) * e;
      car.lookPitch = p0 + (pitch - p0) * e;
      if (k >= 1) return;
      await this.wait(0);
    }
  }

  /** afuera: si mirás la rueda reventada de cerca, termina el prototipo */
  private updateOutside() {
    const { car } = this.g;
    if (this.sawTire) return;
    car.group.updateMatrixWorld(true);
    const tire = car.group.localToWorld(car.flatTireLocal.clone());
    if (this.g.lookingAt(tire, 3.2, 0.9)) {
      this.sawTire = true;
      (async () => {
        await this.wait(0.4);
        await this.line('diego_goma', 0.8);
        this.state = 'tire';
        this.tireStep = 'trunk';
        say('(Las herramientas están en el baúl)', 4500);
      })();
    }
  }

  // ------------------------------------------------------------ escena 3: la rueda
  /** qué dice la mira al apuntar a una parte del auto (null = nada) */
  tireHint(zone: 'trunk' | 'tire' | 'door'): string | null {
    if (this.state !== 'tire' || this.busy) return null;
    const st = this.tireStep;
    if (zone === 'trunk' && st === 'trunk') return 'Abrir el baúl';
    if (zone === 'trunk' && st === 'tools') return 'Sacar las herramientas';
    if (zone === 'tire' && st === 'nuts') return `Aflojar tuerca ${this.nuts + 1}/4 (mantené click)`;
    if (zone === 'tire' && st === 'jack') return 'Levantar con el crique (mantené click)';
    if (zone === 'tire' && st === 'swap') return 'Cambiar la rueda (mantené click)';
    if (zone === 'door' && st === 'locked') return 'Abrir la puerta';
    return null;
  }

  tireClick(zone: 'trunk' | 'tire' | 'door') {
    if (!this.tireHint(zone)) return;
    if (zone === 'trunk') {
      if (this.tireStep === 'tools') {
        const {car, kit, audio} = this.g;
        audio.ratchet(kit.trunkZone.getWorldPosition(new THREE.Vector3()));
        kit.takeTools(car.flatTireLocal);
        this.tireStep = 'nuts';
      } else this.openTrunk();
    }
    if (zone === 'door') this.tryDoor();
  }

  /** mantener click sobre la rueda: avanza el paso actual */
  tireHold(dt: number) {
    if (this.state !== 'tire' || this.busy) return;
    const st = this.tireStep;
    if (st !== 'nuts' && st !== 'jack' && st !== 'swap') return;
    const { audio, car, kit } = this.g;
    const tire = this.tireWorld();
    const secs = st === 'nuts' ? 1.3 : st === 'jack' ? 3 : 2.2;
    this.holdK = Math.min(1, this.holdK + dt / secs);
    this.holdTick -= dt;
    if (this.holdTick <= 0) {
      this.holdTick = st === 'jack' ? 0.32 : 0.2;
      audio.ratchet(tire, st === 'nuts' && Math.random() < 0.35);
    }
    progress.value = this.holdK;
    if (st === 'jack') {
      car.lift = 0.09 * this.holdK;
      kit.setJack(this.holdK);
      // a mitad de camino: el auto se mueve solo
      if (this.holdK > 0.55 && !this.insideDone) this.someoneInside();
    }
    if (this.holdK < 1) return;
    this.holdK = 0;
    progress.value = null;
    if (st === 'nuts') {
      this.nuts++;
      audio.click();
      if (this.nuts < 4) this.figureCloser(this.nuts);
      else {
        this.tireStep = 'jack';
        kit.placeJack(car.flatTireLocal);
        say('(Ahora el crique)', 3000);
      }
    } else if (st === 'jack') {
      this.tireStep = 'swap';
      say('(Sacá la rueda y poné el auxilio)', 3500);
    } else this.swapped();
  }

  /** soltaste el click: se esconde la barra (lo hecho no se pierde) */
  tireRelease() {
    if (progress.value !== null) progress.value = null;
  }

  private tireWorld() {
    const { car } = this.g;
    car.group.updateMatrixWorld(true);
    return car.group.localToWorld(car.flatTireLocal.clone());
  }

  /** un punto sobre la calle, `d` metros detrás del auto */
  private behindCar(d: number) {
    const { car, path } = this.g;
    const s = Math.max(0, Math.min(path.length, car.s - d));
    return path.pointAt(s).addScaledVector(path.rightAt(s), 0.6);
  }

  private async openTrunk() {
    this.busy = true;
    const { audio, car, kit } = this.g;
    car.group.updateMatrixWorld(true);
    const trunk = car.group.localToWorld(new THREE.Vector3(0.4, 0.9, 2.5));
    audio.latch(trunk);
    await this.wait(0.4);
    car.trunkTarget = 1;
    kit.openTrunk();
    audio.door(false, trunk);
    await this.wait(0.9);
    this.busy = false;
    this.tireStep = 'tools';
    this.nuts = 0;
    // entre las herramientas está el saco del tipo
    const jacket = kit.jacket.getWorldPosition(new THREE.Vector3());
    const saw = await this.sched.until(() => this.tireStep !== 'tools' || this.g.lookingAt(jacket, 3.5, 0.93), 6);
    if (this.tireStep !== 'tools') return;
    if (saw) {
      audio.lowSting();
      await this.wait(0.5);
    }
    if (this.tireStep !== 'tools') return;
    await this.line('diego_saco', 0.6);
    if (this.tireStep === 'tools') say('(Sacá las herramientas del baúl)', 4000);
  }

  /** se cortan todas las luces un instante; `then` pasa en la oscuridad */
  private async blink(dur: number, then?: () => void) {
    const { world, car, audio, walker, post, phone } = this.g;
    const flash = walker.flashOn;
    for (const l of world.lamps) l.on = false;
    const hl = car.headlightsOn;
    if (hl) car.toggleHeadlights();
    if (flash) walker.flashlight.intensity = 0;
    phone.flicker(dur);
    audio.staticBurst(dur, 0.12);
    post.boost = 0.5;
    await this.wait(dur);
    then?.();
    for (const l of world.lamps) l.on = true;
    if (hl && !car.headlightsOn) car.toggleHeadlights();
    if (flash && walker.flashOn) walker.flashlight.intensity = 9;
    post.boost = 0;
  }

  /** cada tuerca: un parpadeo y, cuando vuelve la luz, el tipo está más cerca en la calle */
  private async figureCloser(n: number) {
    this.busy = true;
    const { audio, car } = this.g;
    await this.wait(0.3);
    const d = [0, 24, 14, 7][n];
    const p = this.behindCar(d);
    const toCar = car.group.position.clone().sub(p);
    await this.blink(0.45, () => this.hitch.placeAt(p, Math.atan2(toCar.x, toCar.z), 10 + n * 4));
    audio.lowSting();
    this.busy = false;
    if (n === 1) {
      await this.wait(0.8);
      await this.line('diego_figura');
    }
  }

  private insideDone = false;
  /** con el crique a la mitad: el auto se balancea solo y adentro, atrás, hay alguien sentado */
  private async someoneInside() {
    this.insideDone = true;
    const { car, audio } = this.g;
    this.hitch.hide();
    this.hitch.board();
    car.rock = 1;
    audio.thump();
    await this.wait(0.9);
    audio.lowSting();
    await this.line('diego_adentro', 0.4);
    car.rock = 0.6;
    await this.wait(3);
    // y ya no está
    this.hitch.vanish();
  }

  private async swapped() {
    this.busy = true;
    const { g } = this;
    const { car, kit, audio, phone } = g;
    // la foto se saca ahora, con la rueda todavía pinchada y vos agachado
    const photo = g.takePhoto(this.tireWorld());
    g.fadeTo(1, 5);
    audio.ratchet(this.tireWorld(), true);
    await this.wait(0.5);
    car.flat = 0;
    kit.spareUsed();
    car.lift = 0;
    kit.setJack(0);
    this.hitch.hide();
    await this.wait(0.6);
    g.fadeTo(0, 2);
    await this.wait(1.4);
    this.tireStep = 'climax';
    // desde tu celular salió una foto al grupo: sos vos, agachado cambiando la rueda, sacada desde atrás.
    // Vos no la mandaste (no te llega notificación): te enterás porque los pibes contestan.
    phone.setSignal(2);
    phone.sendMine('grupo', '', 'photo', photo);
    await this.wait(1.4);
    this.notify('Luchex', 'jaja quién te sacó esa foto?');
    // si no lo mira, Diego lo saca solo y la ve
    const looked = await this.sched.until(() => phone.isViewing('grupo'), 7);
    if (!looked) {
      audio.click();
      phone.takeOut('read');
    }
    await this.wait(1.8);
    await this.line('diego_foto', 0.4);
    this.notify('Gasoil', 'diego no te des vuelta');
    await this.wait(1.4);
    this.busy = false;
    await this.climax();
  }

  /** pasos que se acercan por detrás y una respiración pegada al oído. ¿Te das vuelta? */
  private async climax() {
    const { audio, walker, camera } = this.g;
    const back = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize().negate();
    const me = walker.body.position.clone();
    for (let i = 0; i < 6; i++) {
      audio.step(me.clone().addScaledVector(back, 7 - i * 1.15).setY(0.1), 0.24);
      await this.wait(0.6);
    }
    audio.breath(me.clone().addScaledVector(back, 0.7).setY(1.6), 0.9);
    const turned = await this.sched.until(() => camera.getWorldDirection(this.tmpV).setY(0).normalize().dot(back) > 0.55, 6);
    if (turned) {
      // está a un metro
      const p = walker.body.position.clone().addScaledVector(back, 1.0);
      const look = walker.body.position.clone().sub(p);
      this.hitch.placeAt(p, Math.atan2(look.x, look.z), 4);
      this.hitch.twitch = 0.5;
      audio.sting();
      this.g.post.boost = 0.4;
      await this.wait(0.75);
    } else {
      // no te diste vuelta: te habla al oído y te toca el hombro
      this.line('tipo_oido');
      await this.wait(1.6);
      walker.shake = 1.3;
      audio.sting();
      await this.wait(0.35);
    }
    await this.blackout();
  }

  /** apagón: cuando vuelve la luz no hay nadie, el auto está bajo y la puerta… cerrada */
  private async blackout() {
    const { g } = this;
    const { car, kit, audio, phone, walker } = g;
    g.fadeTo(1, 20);
    audio.staticBurst(0.6, 0.25);
    g.post.boost = 0;
    this.hitch.hide();
    // en el susto baja el celular (si tenía la linterna, la sigue usando)
    if (phone.state === 'read') {
      if (walker.flashOn) phone.takeOut('low');
      else phone.stow(true);
    }
    await this.wait(1.4);
    // la puerta del conductor se cierra sola, de un golpe
    car.doorTarget = 0;
    audio.door(true, car.doorPivot.getWorldPosition(new THREE.Vector3()).setY(0.9));
    await this.wait(1.6);
    kit.clear();
    car.trunkTarget = 0;
    g.fadeTo(0, 0.7);
    await this.wait(1.2);
    this.tireStep = 'locked';
    this.lockTries = 0;
    say('(Volvé al auto)', 4000);
  }

  /** las trabas suben y bajan solas; a la tercera abre */
  private async tryDoor() {
    this.busy = true;
    const { audio, car } = this.g;
    const door = car.doorPivot.getWorldPosition(new THREE.Vector3()).setY(0.9);
    this.lockTries++;
    audio.latch(door, this.lockTries < 3);
    audio.locks(door, this.lockTries < 3 ? 5 : 2);
    await this.wait(1.2);
    if (this.lockTries === 1) await this.line('diego_trabas', 0.2);
    if (this.lockTries < 3) {
      this.busy = false;
      return;
    }
    this.tireStep = 'done';
    audio.door(false, door);
    car.doorTarget = 1;
    await this.wait(0.5);
    await this.getBackIn();
  }

  /** arriba del auto otra vez. El GPS vuelve a la normalidad… y desde el baúl, golpes */
  private async getBackIn() {
    const { g } = this;
    const { car, audio, gps } = g;
    g.fadeTo(1, 3);
    await this.wait(0.5);
    g.enterCar();
    car.doorTarget = 0;
    audio.door(true, car.doorPivot.getWorldPosition(new THREE.Vector3()).setY(0.9));
    if (audio.radioOn) audio.stopRadio();
    g.fadeTo(0, 1);
    await this.wait(1.6);
    gps.setMode('normal');
    gps.speak('Ruta recalculada. Continúe hacia Los Alerces.', true);
    await this.wait(3);
    const trunk = () => car.group.localToWorld(new THREE.Vector3(0.4, 0.7, 2.4));
    audio.knock(trunk(), 3);
    car.shake = 0.6;
    await this.wait(2.2);
    await this.line('diego_baul', 0.5);
    audio.knock(trunk(), 4);
    car.shake = 0.8;
    await this.wait(2.5);
    this.state = 'returning';
    this.lockDrive = false;
    car.maxSpeed = 8;
    g.country.show();
    g.home.show();
    g.rain.target = 0;
    say('Seguí manejando hacia Los Alerces', 3500);
  }

  // ------------------------------------------------------------ escena 8: el country
  private enterCountry() {
    this.state = 'country';
    this.homeT = 0;
    this.homeHints = 0;
    this.cDone.clear();
    this.cMoved = false;
  }

  /** una sola vez por clave */
  private once(key: string) {
    if (this.cDone.has(key)) return false;
    this.cDone.add(key);
    return true;
  }

  /** manejando adentro del country: la garita vacía, la barrera, los lomos de burro, y casa */
  private updateCountry(dt: number) {
    const { car, country, audio } = this.g;
    const { path } = country;
    const s = car.s;
    // si no arranca, una ayuda
    this.homeT += dt;
    if (s > 5) this.cMoved = true;
    if (!this.cMoved && this.homeT > 9 + this.homeHints * 10 && this.homeHints < 2) {
      this.homeHints++;
      say('Apretá W para avanzar', 3500);
    }
    // lomos de burro: primero las ruedas de adelante, después las de atrás
    country.bumps.forEach((b, i) => {
      for (const [k, off] of [
        ['f', -1.3],
        ['r', 1.5],
      ] as const) {
        if (s > b + off && this.once(`bump${i}${k}`)) {
          car.shake = Math.min(1, 0.35 + Math.abs(car.speed) * 0.08);
          audio.thump();
        }
      }
    });
    // la garita: luz prendida, la silla girando, nadie
    if (s > country.gateS - 16 && this.once('garita')) {
      this.line('diego_garita', 0.2);
      this.notify('Gasoil', 'diego, ya estás en casa? aparecés conectado');
    }
    // ya adentro, la barrera baja sola atrás tuyo
    if (s > country.gateS + 22 && this.once('barrera')) {
      country.lowerBarrier();
      audio.barrier(country.barrierPos, 2.25);
      this.wait(3).then(() => this.line('diego_barrera', 0.2));
    }
    // en la calle de casa
    if (s > path.corners[0].s + 16 && this.once('nadie')) this.line('diego_nadie', 0.2);
    // frena solo en la entrada de casa
    const left = path.length - 2 - s;
    car.maxSpeed = left < 9 ? Math.max(0.5, left * 0.75 + 0.4) : 6;
    if (left < 0.05 && this.once('parked')) this.parkHome();
  }

  /** estacionado en la entrada de casa: apaga las luces y respira */
  private async parkHome() {
    const { car, audio, home } = this.g;
    this.lockDrive = true;
    car.speed = 0;
    car.parked = home.park;
    await this.wait(0.9);
    audio.click();
    if (car.headlightsOn) car.toggleHeadlights();
    await this.wait(0.8);
    await this.line('diego_llegue', 0.5);
    this.state = 'arrived';
    this.homeT = 0;
    this.homeHints = 0;
  }

  // ------------------------------------------------------------ final: la casa
  /** se baja del auto en casa: apaga el motor y las luces */
  private async getOutHome() {
    this.state = 'home_out';
    const { audio, car, home } = this.g;
    audio.engineOff();
    await this.grabPhone();
    if (car.headlightsOn) car.toggleHeadlights();
    await this.wait(0.6);
    car.group.updateMatrixWorld(true);
    audio.door(false, car.doorPivot.localToWorld(new THREE.Vector3(0, 0.9, 1)));
    car.doorTarget = 1;
    await this.wait(0.45);
    this.g.fadeTo(1, 3);
    await this.wait(0.4);
    // mirando hacia la puerta de casa
    const door = home.doorPivot.getWorldPosition(new THREE.Vector3());
    const from = car.group.localToWorld(new THREE.Vector3(-1.05, 0, -0.45));
    this.g.exitCar(Math.atan2(-(door.x - from.x), -(door.z - from.z)), (p) => home.bounds(p));
    audio.outside = true;
    this.g.fadeTo(0, 1.2);
    await this.wait(1.4);
    // el portazo del auto
    car.doorTarget = 0;
    audio.door(true, car.doorPivot.getWorldPosition(new THREE.Vector3()).setY(0.9));
    say('Entrá a la casa', 4000);
  }

  /** click en la puerta de entrada */
  openFront() {
    if (this.state !== 'home_out' || this.g.home.doorTarget > 0) return;
    const { home, audio } = this.g;
    home.doorTarget = 1;
    audio.door(false, home.doorPivot.getWorldPosition(new THREE.Vector3()).setY(1.1));
  }

  private async enterHouse() {
    this.state = 'home_in';
    this.homeT = 0;
    this.homeHints = 0;
    const { home, audio } = this.g;
    await this.wait(1.6);
    // la puerta se cierra sola atrás tuyo
    home.doorTarget = 0;
    await this.wait(0.5);
    audio.door(true, home.doorPivot.getWorldPosition(new THREE.Vector3()).setY(1.1));
    await this.wait(1.2);
    await this.line('diego_casa');
  }

  /** se sienta frente a la notebook: el chat de Steam ya está que arde */
  async sit() {
    if (this.state !== 'home_in') return;
    this.state = 'desk';
    const { g } = this;
    const lap = g.home.laptop;
    g.sitDown();
    await this.wait(1.4);
    const fight: [string, string, number][] = [
      // el chiste de China: UNA sola vez
      ['Gasoil', '你们几点开始？我这边是中午', 1.3],
      ['Gripal', 'Gasoil, tanto tiempo en China te cambió las letras otra vez', 1.5],
      ['Gasoil', 'jajaja perdón, el teclado. decía que ya estoy en el lobby, acá es mediodía', 1.6],
      ['Luchex', 'bueno llegó el profe o no', 1.2],
      ['santi_ago', 'gripal si vas francos otra vez me voy', 1.4],
      ['Gripal', 'y vos vas a ir aztecas a hacer rush al minuto 8 como siempre', 1.8],
      ['santi_ago', 'el rush es una estrategia', 1.0],
      ['Gripal', 'el rush es de cobarde', 1.0],
      ['Paul_ok', 'JAJAJAJA ya empezaron', 0.9],
      ['Luchex', 'teacher te vemos conectado. entrá que estos se matan', 1.6],
      ['Gasoil', 'llegaste bien diego?', 1.3],
      ['Gasoil', 'recién vi que te conectaste dos veces', 1.5],
      ['Luchex', 'será el celu. dale profe, falta uno', 1.4],
      ['Gripal', 'si no entra en un minuto armamos 2v2 y el profe que mire', 1.8],
      ['santi_ago', 'el profe siempre llega tarde y encima juega mal', 1.5],
      ['Paul_ok', 'JAJAJAJAJA', 0.6],
    ];
    for (const [from, text, typing] of fight) {
      if (this.state !== 'desk') return;
      lap.setTyping(from);
      await this.wait(typing);
      lap.push(from, text);
      g.audio.pop();
      await this.wait(0.7);
      // Dejá que se lea el eco del viaje antes de abrir el juego.
      if (text === 'será el celu. dale profe, falta uno') lap.ageEnabled = true;
    }
    await this.wait(2);
    if (this.state === 'desk') say('(Hacé click en el Age)', 4000);
  }

  /** click en un ícono del escritorio */
  onLaptopClick(id: string | null) {
    if (this.state !== 'desk') return;
    if (id === 'notas' && !this.notasLine) {
      this.notasLine = true;
      this.line('diego_notas');
    }
    if (id === 'age' && this.g.home.laptop.view === 'loading') this.openAge();
  }

  /** se abre el Age, suena la música y termina el juego */
  private async openAge() {
    this.state = 'final';
    const { g } = this;
    await this.wait(2.8);
    const stop = await g.audio.ageMusic();
    await this.wait(3.4);
    await this.line('diego_age', 0.4);
    // y un trueno, por las dudas
    g.rain.flash();
    g.audio.thunder(0.7, 0.8);
    await this.wait(2.6);
    g.fadeTo(1, 0.22);
    await this.wait(5);
    stop();
    g.end();
  }

  /** te fuiste muy lejos del auto */
  tooFar() {
    if (this.farLine) return;
    this.farLine = true;
    this.line('diego_lejos').then(() => this.wait(8).then(() => (this.farLine = false)));
  }

  // ------------------------------------------------------------ debug
  skipToDrive() {
    this.g.world.trafficLight.set('green');
    this.g.phone.wake();
    this.state = 'drive';
    this.g.gps.enable();
  }

  debugLoop() {
    this.skipToDrive();
    this.signalLost = true;
    this.g.phone.setSignal(0);
    this.sighted = true;
    this.loops = 1;
    this.hitch.standing.visible = true;
    this.hitch.setMirrorOnly(false);
  }

  debugMirror() {
    this.skipToDrive();
    this.sighted = true;
    this.hitch.standing.visible = true;
  }

  /** recién reventada la rueda, esperando que te bajes */
  debugStranded() {
    this.skipToDrive();
    this.hitch.standing.visible = false;
    this.dialogueDone = true;
    this.vanished = true;
    this.g.car.s = this.g.path.punctureS;
    this.state = 'end';
    this.tireBang();
  }

  /** directo afuera, con la rueda ya reventada */
  debugOut() {
    this.skipToDrive();
    this.hitch.standing.visible = false;
    this.g.car.s = this.g.path.punctureS;
    this.g.car.flat = 1;
    this.lockDrive = true;
    this.state = 'stranded';
    this.getOut();
  }

  /** afuera, empezando a cambiar la rueda (&tirechange=trunk|nuts|jack|swap|locked|photo) */
  debugTire(step: string) {
    this.debugOut();
    (async () => {
      await this.sched.until(() => this.g.mode === 'walk');
      this.sawTire = true;
      this.state = 'tire';
      const photo = step === 'photo';
      if (photo) step = 'swap';
      this.tireStep = step as TireStep;
      if (step !== 'trunk' && step !== 'locked') {
        this.g.car.trunkTarget = 1;
        this.g.kit.openTrunk();
        if (step !== 'tools') this.g.kit.takeTools(this.g.car.flatTireLocal);
      }
      if (step === 'jack' || step === 'swap') this.g.kit.placeJack(this.g.car.flatTireLocal);
      if (step === 'nuts') this.nuts = 0;
      if (step === 'locked') {
        this.g.car.flat = 0;
        this.g.car.doorTarget = 0;
        this.g.kit.clear();
      }
      if (photo) {
        // parado al lado de la rueda, como cuando la cambiás
        const tire = this.tireWorld();
        const right = this.g.path.rightAt(this.g.car.s);
        this.g.walker.body.position.copy(tire).addScaledVector(right, 1.3).setY(0);
        this.g.walker.yaw = Math.atan2(right.x, right.z);
        this.g.walker.pitch = -0.5;
        await this.wait(0.5);
        this.swapped();
      }
    })();
  }

  /** afuera del country, recién llegado (&country) */
  debugCountry() {
    this.skipToDrive();
    this.hitch.standing.visible = false;
    this.dialogueDone = true;
    this.vanished = true;
    this.g.arriveCountry();
    this.g.rain.target = this.g.rain.intensity = 0;
    this.enterCountry();
  }

  /** recién llegado a casa, sentado en el auto */
  debugHome() {
    this.skipToDrive();
    this.hitch.standing.visible = false;
    this.g.arriveHome();
    this.g.rain.target = this.g.rain.intensity = 0;
    this.state = 'arrived';
  }

  /** ya adentro de casa */
  debugHouse() {
    this.debugHome();
    this.g.home.doorTarget = 1;
    this.state = 'home_out';
    this.g.exitCar(0, (p) => this.g.home.bounds(p));
    this.g.walker.body.position.copy(this.g.home.seat.pos).add(new THREE.Vector3(1.5, 0, 3));
  }

  /** sentado frente a la notebook */
  debugDesk() {
    this.debugHouse();
    this.state = 'home_in';
    this.sit();
  }

  debugPassenger() {
    this.skipToDrive();
    this.loops = 1;
    this.sighted = true;
    this.hitch.standing.visible = true;
    this.hitch.setMirrorOnly(false);
    this.board();
  }
}
