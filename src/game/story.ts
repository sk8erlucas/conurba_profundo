import * as THREE from 'three';
import type { Game } from './Game';
import { say } from '../ui/store';
import { LINES, type LineId } from './lines';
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

type State = 'intro' | 'red' | 'chat' | 'drive' | 'boarding' | 'passenger' | 'end';

/** dónde está el tipo haciendo dedo y el bucle (metros sobre el camino) */
export const HITCH_S = 166;
const LOOP_END = 192;
const LOOP_BACK = 128;
const SIGNAL_LOST_S = 60;

const A1 = ['Estoy en un rato', 'Llego en 20, armen', 'Voy manejando, ahora les escribo'];
const A2 = ['Por la ruta, la de siempre', 'Corto por adentro del barrio', 'Ni idea, me lleva el GPS'];
const A3 = ['Ahí va 📍', 'Para qué?', 'Ya llego, tranqui'];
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
  'Para qué?': 'no me busquen',
  'Ya llego, tranqui': 'ya llegué',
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
  private vanished = false;

  constructor(private g: Game) {
    const p = g.path.pointAt(HITCH_S);
    const right = g.path.rightAt(HITCH_S);
    const pos = p.clone().addScaledVector(right, 4.1);
    const faceYaw = Math.atan2(-right.x, -right.z);
    this.hitch = new Hitchhiker(g.scene, pos, faceYaw, g.car.passengerSeat);
    g.phone.onOption = (c, i) => this.answer?.(c, i);
  }

  get blocked() {
    return this.g.world.trafficLight.state !== 'green';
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
      else if (this.wrongCount === 3) await this.line('diego_mensaje_2');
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
    this.hitch.update(dt, car.group.position, this.t);

    // perros a lo lejos, siempre
    this.nextBark -= dt;
    if (this.nextBark <= 0 && audio.started) {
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
      if (!this.signalLost && car.s > SIGNAL_LOST_S) {
        this.signalLost = true;
        phone.setSignal(0);
        this.wait(1.5).then(() => this.line('diego_sin_senal'));
      }
      if (!this.sighted && car.s > HITCH_S + 3) {
        // aparece en el espejo: mirando para adelante no estaba
        this.sighted = true;
        this.hitch.standing.visible = true;
        audio.lowSting();
        this.wait(1.6).then(() => this.line('diego_espejo'));
      }
      if (this.sighted && car.s > LOOP_END) this.loop();
      if (this.loops >= 1 && Math.abs(car.speed) < 0.05 && car.s > HITCH_S - 16 && car.s < HITCH_S + 1.5) this.board();
    }

    if (this.state === 'passenger' && !this.vanished) {
      // si lo mirás mucho por el espejo…
      if (this.g.lookingAtMirror()) this.stareT += dt;
      if (!this.staredLine && this.stareT > 3) {
        this.staredLine = true;
        this.line('tipo_mira');
      }
    }

    if ((this.state === 'passenger' || this.state === 'drive') && this.dialogueDone && car.s > path.length - 25) {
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
    await this.wait(0.8);
    await this.msg('santi_ago', 'dale que armamos 3v3', 1.3);
    await this.msg('Gripal', 'yo voy con francos, no me rompan las bolas', 1.6);
    await this.msg('Paul_ok', 'el teacher siempre llega tarde jajaja', 1.2);
    const a1 = await this.ask(A1);
    await this.send(A1[a1]);
    await this.msg('Luchex', ['jajaja qué decís, si sos el que más quería jugar', 'jaja no seas mala leche, te esperamos', 'jajaja y entonces quién escribe?'][a1], 1.6);
    await this.msg('Luchex', 'dale gracioso. por dónde venís?', 1.3);
    const a2 = await this.ask(A2);
    await this.send(A2[a2]);
    await this.msg(
      'santi_ago',
      ['re poético el profe hoy jaja', 'quién te lleva? te pediste un remis? jaja', 'el GPS ese te va a meter en cualquier lado jaja'][a2],
      1.4,
    );
    // el chiste de China: UNA sola vez
    await this.msg('Gasoil', '你们几点开始？我这边是中午', 1.8);
    await this.msg('Gripal', 'Gasoil, tanto tiempo en China te cambió las letras otra vez', 1.7);
    await this.msg('Gasoil', 'jajaja perdón, el teclado. decía a qué hora arrancan, acá es mediodía', 1.9);
    await this.msg('Paul_ok', 'cuando llegue el profe, como siempre', 1.2);
    await this.msg('Luchex', 'diego mandá ubicación así te vamos esperando', 1.4);
    const a3 = await this.ask(A3);
    if (a3 === 0) await this.send('Ubicación en tiempo real', 'location');
    else await this.send(A3[a3]);
    if (a3 === 1) await this.msg('Luchex', 'nadie te busca jaja, te esperamos para jugar', 1.3);
    if (a3 === 2) await this.msg('Luchex', 'dónde? no te veo jaja', 1.3);
    await this.msg(
      'santi_ago',
      a3 === 0
        ? 'che, tu ubicación te marca parado en el mismo lugar hace 20 minutos'
        : 'igual te veo en la app de ubicación jaja. te marca parado en el mismo lugar hace 20 minutos',
      2,
    );
    await this.msg('Paul_ok', 'el GPS de mierda ese', 1.0);
    phone.flicker(0.4);
    audio.staticBurst(0.25, 0.06);
    world.trafficLight.setBrightness(0.3);
    await this.wait(0.15);
    world.trafficLight.setBrightness(1);
    await this.wait(1.2);
    await this.msg('Gasoil', 'diego estás solo en el auto?', 2.4);
    await this.msg('Gripal', 'qué pregunta es esa', 1.0);
    await this.msg('Gasoil', 'nada. me pareció.', 1.8);
    await this.wait(0.6);
    await this.line('diego_gasoil');
    await this.wait(0.5);
    // verde
    world.trafficLight.set('green');
    this.state = 'drive';
    this.greenT = 0;
    this.greenS = this.g.car.s;
    this.nextHonk = 1.6; // un bocinazo de atrás avisa que está en verde
    await this.wait(2.4);
    await this.line('diego_verde');
    this.g.gps.enable();
  }

  /** mensaje del grupo: si no lo estás mirando, suena y vibra */
  private notify(from: string, text: string) {
    const { phone, audio } = this.g;
    const viewing = phone.isViewing('grupo');
    phone.receive('grupo', from, text);
    if (viewing) audio.pop();
    else audio.notify();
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
    // se sube atrás: puerta trasera
    audio.door();
    car.shake = 0.6;
    await this.wait(1.1);
    this.hitch.board();
    audio.door(true);
    car.shake = 1;
    await this.wait(1.4);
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
    // esperar a que gires la cabeza hacia él (o 7 segundos)
    const looked = await this.sched.until(() => car.lookYaw < -0.95, 7);
    if (looked) {
      audio.sting();
      post.boost = 0.7;
      this.hitch.twitch = 1;
      car.shake = 1;
      await this.wait(0.55);
    }
    // apagón
    for (const l of world.lamps) l.on = false;
    const hl = car.headlightsOn;
    if (hl) car.toggleHeadlights();
    audio.staticBurst(0.7, 0.25);
    post.boost = 0.9;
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
    await this.line('diego_rueda', 0.6);
    this.g.end();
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

  debugPassenger() {
    this.skipToDrive();
    this.loops = 1;
    this.board();
  }
}
