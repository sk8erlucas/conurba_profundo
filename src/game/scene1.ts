import * as THREE from 'three';
import type { Game } from './Game';
import { say } from '../ui/store';

/** Esperas en tiempo de juego (se frenan con la pausa). */
class Sched {
  t = 0;
  private waits: { at: number; res: () => void }[] = [];
  wait(s: number) {
    return new Promise<void>((res) => this.waits.push({ at: this.t + s, res }));
  }
  update(dt: number) {
    this.t += dt;
    const due = this.waits.filter((w) => w.at <= this.t);
    this.waits = this.waits.filter((w) => w.at > this.t);
    due.forEach((w) => w.res());
  }
}

type State = 'intro' | 'red' | 'buzz' | 'chat' | 'choose' | 'sending' | 'replies' | 'drive' | 'end';

const OPTIONS = ['Estoy en un rato', 'Llego en 20, armen', 'Voy manejando, ahora les escribo'];
const WRONG = ['no llego', 'hay alguien en la esquina'];
const RED_LINES = ['Está en rojo…', 'Dale, cambiá…', 'No pasa nadie y yo acá como un boludo esperando.', 'Está en rojo.'];

/**
 * Escena 1: el semáforo en rojo.
 * rojo → W no deja (tironcito) → vibra el celular → chat del grupo →
 * respondés → estática → se manda otra cosa → los pibes contestan normal → verde.
 */
export class Scene1 {
  state: State = 'intro';
  private sched = new Sched();
  private t = 0;
  private attempts = 0;
  private weirdDone = false;
  private nextBark = 6;
  private phoneHintShown = false;

  constructor(private g: Game) {}

  get blocked() {
    return this.g.world.trafficLight.state !== 'green';
  }

  begin() {
    this.state = 'red';
    this.t = 0;
  }

  /** para debug: saltar directo a manejar */
  skipToDrive() {
    this.g.world.trafficLight.set('green');
    this.g.phone.mode = 'chat';
    this.state = 'drive';
    this.g.gps.enable();
  }

  onLurch() {
    this.g.audio.thump();
    const line = RED_LINES[Math.min(this.attempts, RED_LINES.length - 1)];
    this.attempts++;
    if (this.attempts === 6 && !this.weirdDone) this.weird();
    else say(line, 2200);
  }

  onPhonePicked() {
    if (this.state === 'buzz') {
      this.state = 'chat';
      this.chatSequence();
    }
  }

  onPhoneDown() {}

  onChoose(i: number) {
    if (this.state !== 'choose') return;
    this.state = 'sending';
    this.g.audio.click();
    this.sendSequence(OPTIONS[i]);
  }

  update(dt: number) {
    this.sched.update(dt);
    this.t += dt;
    const { phone, audio, car } = this.g;

    // perros a lo lejos, siempre
    this.nextBark -= dt;
    if (this.nextBark <= 0 && audio.started) {
      this.nextBark = 7 + Math.random() * 14;
      const a = Math.random() * Math.PI * 2;
      const d = 35 + Math.random() * 90;
      const p = car.group.position;
      audio.bark(new THREE.Vector3(p.x + Math.cos(a) * d, 0.5, p.z + Math.sin(a) * d));
    }

    if (this.state === 'red') {
      const stopped = car.s >= this.g.path.stopS - 0.3;
      if ((stopped && this.attempts >= 2 && this.t > 3) || this.t > 10) {
        this.state = 'buzz';
        phone.notify('Age of empires lovers', 'Luchex: diego estas para jugar?');
        phone.messages = [{ from: 'Luchex', text: 'diego estas para jugar?', time: '23:12' }];
        audio.pop();
      }
    }
    // si ya tenía el celular en la mano cuando llegó el mensaje
    if (this.state === 'buzz' && phone.state === 'hand') {
      phone.mode = 'chat';
      phone.vibrating = false;
      this.state = 'chat';
      this.chatSequence();
    }
    if (this.state === 'buzz' && !this.phoneHintShown && this.t > 1) {
      this.phoneHintShown = true;
      this.sched.wait(1.5).then(() => this.state === 'buzz' && say('(El celular vibra en la consola)', 2600));
    }
    if (this.state === 'drive' && car.s > this.g.path.length - 25) {
      this.state = 'end';
      this.g.end();
    }
  }

  private async typeMsg(from: string, text: string, typingFor: number) {
    const { phone, audio } = this.g;
    phone.setTyping(from);
    await this.sched.wait(typingFor);
    phone.setTyping(null);
    phone.addMessage({ from, text });
    audio.pop();
    await this.sched.wait(0.6);
  }

  private async chatSequence() {
    const { phone } = this.g;
    await this.sched.wait(0.9);
    await this.typeMsg('santi_ago', 'dale que armamos 3v3', 1.4);
    await this.typeMsg('加斯顿', '你们什么时候开始？', 1.7);
    await this.typeMsg('Gripal', 'traducí gastón', 1.0);
    await this.sched.wait(0.5);
    phone.setOptions(OPTIONS);
    this.state = 'choose';
  }

  private async sendSequence(text: string) {
    const { phone, audio, post } = this.g;
    phone.setOptions(null);
    for (let i = 1; i <= text.length; i++) {
      phone.setDraft(text.slice(0, i));
      await this.sched.wait(0.035 + Math.random() * 0.05);
    }
    await this.sched.wait(0.35);
    audio.click();
    // estática: el celular "se rompe" y manda otra cosa
    phone.glitch = 1;
    post.boost = 0.6;
    audio.staticBurst(1.7);
    audio.radioGlitch(1.7);
    this.g.world.trafficLight.setBrightness(0.2);
    await this.sched.wait(0.6);
    this.g.world.trafficLight.setBrightness(1);
    await this.sched.wait(1.1);
    phone.glitch = 0;
    post.boost = 0;
    phone.setDraft('');
    const wrong = WRONG[Math.floor(Math.random() * WRONG.length)];
    phone.addMessage({ from: 'Vos', text: wrong, me: true });
    audio.pop(true);
    await this.sched.wait(1.3);
    say('¿Qué…? Yo no escribí eso.', 3000);
    await this.sched.wait(1.2);
    await this.typeMsg('Luchex', 'jajaja dale', 1.3);
    await this.typeMsg('Paul_ok', 'jajaja', 0.9);
    await this.typeMsg('加斯顿', '那不是迭戈', 2.0);
    await this.typeMsg('Gripal', 'traducí gastón', 1.0);
    this.state = 'replies';
    await this.sched.wait(1.5);
    // verde
    this.g.world.trafficLight.set('green');
    this.state = 'drive';
    say('Verde. Por fin.', 2200);
    await this.sched.wait(1.2);
    this.g.gps.enable();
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
      await this.sched.wait(dur);
      post.boost = 0;
    }
    world.figure.visible = false;
    await this.sched.wait(0.8);
    say('…¿Qué fue eso?', 2500);
  }
}
