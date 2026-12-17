import * as THREE from 'three';

/**
 * Todo el sonido es sintetizado con Web Audio (como hace midu en The Last Deploy):
 * motor, viento, zumbido de faroles, perros, estática, vibración del celular, radio.
 * Los sonidos del mundo usan paneo HRTF: con auriculares se sienten en 3D.
 * En la Fase 2/3 se suman grabaciones reales encima.
 */
export class AudioSys {
  ctx!: AudioContext;
  master!: GainNode;
  /** el mundo de afuera (viento, faroles, fuegos): en el country se apaga todo */
  private amb!: GainNode;
  private reverbIn!: GainNode;
  private white!: AudioBuffer;
  private brown!: AudioBuffer;
  private engine?: { o1: OscillatorNode; o2: OscillatorNode; filter: BiquadFilterNode; gain: GainNode };
  private wind?: { filter: BiquadFilterNode; gain: GainNode };
  private radio?: { gain: GainNode; timer: number; bus: GainNode };
  radioOn = false;
  started = false;
  private volume = 0.9;
  /** afuera del auto el motor se escucha más bajo y opaco */
  outside = false;
  private v = new THREE.Vector3();
  private f = new THREE.Vector3();
  private u = new THREE.Vector3();
  private q = new THREE.Quaternion();

  init(humPositions: THREE.Vector3[] = [], firePositions: THREE.Vector3[] = []) {
    if (this.started) {
      this.ctx.resume();
      return;
    }
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(this.ctx.destination);
    this.amb = this.ctx.createGain();
    this.amb.connect(this.master);

    // reverb con respuesta al impulso generada (calle abierta, eco largo)
    const conv = this.ctx.createConvolver();
    conv.buffer = this.impulse(3.2, 2.6);
    this.reverbIn = this.ctx.createGain();
    this.reverbIn.gain.value = 0.6;
    this.reverbIn.connect(conv).connect(this.master);

    this.white = this.noise('white', 3);
    this.brown = this.noise('brown', 6);
    this.startEngine();
    this.startWind();
    for (const p of humPositions) this.hum(p);
    for (const p of firePositions) this.fire(p);
    this.started = true;
    this.loadSamples();
  }

  setVolume(value: number) {
    this.volume = THREE.MathUtils.clamp(value, 0, 1);
    if (this.started) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
  }

  // ---------- grabaciones (public/audio, ver CREDITS.md) ----------
  private samples: Record<string, AudioBuffer> = {};
  private async loadSamples() {
    await Promise.all(
      ['steps', 'door_open', 'door_close', 'rain'].map(async (n) => {
        try {
          const r = await fetch(`${import.meta.env.BASE_URL}audio/${n}.mp3`);
          if (!r.ok) return;
          this.samples[n] = await this.ctx.decodeAudioData(await r.arrayBuffer());
        } catch {
          /* si falla queda el sintetizado */
        }
      }),
    );
  }

  /** reproduce una grabación (o un pedazo) hacia `dest` */
  private play(name: string, dest: AudioNode, gain: number, rate = 1, offset = 0, dur?: number) {
    const buf = this.samples[name];
    if (!buf) return false;
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    s.connect(g).connect(dest);
    s.start(this.ctx.currentTime, offset, dur);
    return true;
  }

  private impulse(seconds: number, decay: number) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  private noise(type: 'white' | 'brown', seconds: number) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'white') d[i] = w;
      else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
    return buf;
  }

  private src(buf: AudioBuffer, loop = false) {
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.loop = loop;
    return s;
  }

  private panner(pos: THREE.Vector3, ref = 8) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = 1;
    p.maxDistance = 400;
    if (p.positionX) {
      p.positionX.value = pos.x;
      p.positionY.value = pos.y;
      p.positionZ.value = pos.z;
    } else p.setPosition(pos.x, pos.y, pos.z);
    return p;
  }

  private env(g: GainNode, t: number, peak: number, attack: number, release: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
  }

  // ---------- loops ----------
  private startEngine() {
    const c = this.ctx;
    const o1 = c.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = 32;
    const o2 = c.createOscillator();
    o2.type = 'square';
    o2.frequency.value = 16;
    const g2 = c.createGain();
    g2.gain.value = 0.35;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 150;
    filter.Q.value = 2;
    const gain = c.createGain();
    gain.gain.value = 0.09;
    // traqueteo del motor viejo
    const lfo = c.createOscillator();
    lfo.frequency.value = 7;
    const lfoG = c.createGain();
    lfoG.gain.value = 0.03;
    lfo.connect(lfoG).connect(gain.gain);
    o1.connect(filter);
    o2.connect(g2).connect(filter);
    filter.connect(gain).connect(this.master);
    o1.start();
    o2.start();
    lfo.start();
    this.engine = { o1, o2, filter, gain };
  }

  private startWind() {
    const s = this.src(this.brown, true);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 350;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;
    s.connect(filter).connect(gain).connect(this.amb);
    s.start();
    this.wind = { filter, gain };
  }

  /** zumbido eléctrico de un farol de sodio */
  hum(pos: THREE.Vector3) {
    const c = this.ctx;
    const g = c.createGain();
    g.gain.value = 0.035;
    for (const [f, a] of [
      [100, 1],
      [200, 0.4],
      [300, 0.15],
    ]) {
      const o = c.createOscillator();
      o.frequency.value = f + Math.random() * 0.6;
      const og = c.createGain();
      og.gain.value = a;
      o.connect(og).connect(g);
      o.start();
    }
    const p = this.panner(pos, 1.5);
    p.panningModel = 'equalpower';
    g.connect(p).connect(this.amb);
  }

  /** fuego en la calle: rugido grave + chasquidos de madera y goma, en 3D */
  fire(pos: THREE.Vector3, level = 0.6) {
    const c = this.ctx;
    const roar = this.src(this.brown, true);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    const g = c.createGain();
    g.gain.value = 0.3 * level;
    // chasquidos: 5 s de impulsos al azar, en loop
    const buf = c.createBuffer(1, c.sampleRate * 5, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < 260; i++) {
      const len = Math.floor(40 + Math.random() * 500);
      const at = Math.floor(Math.random() * (d.length - len));
      const amp = Math.random() ** 2.2;
      for (let k = 0; k < len; k++) d[at + k] += (Math.random() * 2 - 1) * amp * Math.exp(-k / (len / 5));
    }
    const crackle = this.src(buf, true);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 900;
    const cg = c.createGain();
    cg.gain.value = 0.8 * level;
    const p = this.panner(pos, 2.2);
    p.panningModel = 'equalpower';
    roar.connect(lp).connect(g).connect(p);
    crackle.connect(hp).connect(cg).connect(p);
    p.connect(this.amb);
    roar.start(c.currentTime, Math.random() * 4);
    crackle.start(c.currentTime, Math.random() * 4);
  }

  /** el ñandú brama: un "bmmm" grave y largo, como un tambor con la boca cerrada */
  nanduBoom(pos: THREE.Vector3) {
    const c = this.ctx;
    const t = c.currentTime;
    const out = this.panner(pos, 3);
    out.connect(this.master);
    out.connect(this.reverbIn);
    for (let k = 0; k < 2; k++) {
      const t0 = t + k * 1.3;
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(78, t0);
      o.frequency.exponentialRampToValueAtTime(62, t0 + 1.0);
      const trem = c.createOscillator();
      trem.frequency.value = 9;
      const tg = c.createGain();
      tg.gain.value = 0.25;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
      trem.connect(tg).connect(g.gain);
      o.connect(g).connect(out);
      o.start(t0);
      trem.start(t0);
      o.stop(t0 + 1.2);
      trem.stop(t0 + 1.2);
    }
  }

  setDrive(speedNorm: number, throttle: number) {
    if (!this.engine || !this.wind) return;
    const t = this.ctx.currentTime;
    if (!this.engineOn) {
      this.wind.gain.gain.setTargetAtTime(0.03, t, 0.4);
      return;
    }
    const f = 32 + speedNorm * 38 + throttle * 16;
    this.engine.o1.frequency.setTargetAtTime(f, t, 0.15);
    this.engine.o2.frequency.setTargetAtTime(f / 2, t, 0.15);
    this.engine.filter.frequency.setTargetAtTime((this.outside ? 110 : 150) + throttle * 420 + speedNorm * 250, t, 0.15);
    this.engine.gain.gain.setTargetAtTime(this.engineOn ? (0.08 + throttle * 0.05) * (this.outside ? 0.4 : 1) : 0, t, 0.2);
    this.wind.gain.gain.setTargetAtTime(0.04 + speedNorm * 0.1, t, 0.4);
    this.wind.filter.frequency.setTargetAtTime(300 + speedNorm * 600, t, 0.4);
  }

  // ---------- one-shots ----------
  /** perro ladrando a lo lejos, en 3D */
  bark(pos: THREE.Vector3) {
    const c = this.ctx;
    const t0 = c.currentTime + 0.05;
    const out = c.createGain();
    out.gain.value = 1;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1600;
    const pan = this.panner(pos, 10);
    out.connect(lp).connect(pan).connect(this.master);
    const send = c.createGain();
    send.gain.value = 0.7;
    lp.connect(send).connect(this.reverbIn);
    const n = 2 + Math.floor(Math.random() * 4);
    const pitch = 0.8 + Math.random() * 0.5;
    let t = t0;
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(560 * pitch, t);
      o.frequency.exponentialRampToValueAtTime(240 * pitch, t + 0.13);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 850 * pitch;
      bp.Q.value = 2.5;
      const g = c.createGain();
      this.env(g, t, 0.9, 0.012, 0.16);
      o.connect(bp).connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.3);
      const ns = this.src(this.white);
      const nb = c.createBiquadFilter();
      nb.type = 'bandpass';
      nb.frequency.value = 1300;
      const ng = c.createGain();
      this.env(ng, t, 0.3, 0.005, 0.1);
      ns.connect(nb).connect(ng).connect(out);
      ns.start(t, Math.random() * 2);
      ns.stop(t + 0.2);
      t += 0.22 + Math.random() * 0.25;
    }
  }

  /** vibración del celular sobre la consola */
  buzz() {
    const c = this.ctx;
    for (let k = 0; k < 2; k++) {
      const t = c.currentTime + k * 0.5;
      const o = c.createOscillator();
      o.type = 'square';
      o.frequency.value = 150;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 320;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.02);
      g.gain.setValueAtTime(0.22, t + 0.32);
      g.gain.linearRampToValueAtTime(0, t + 0.35);
      o.connect(lp).connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 0.4);
    }
  }

  /** notificación del celular: dos tonos, se escucha aunque no lo estés mirando */
  notify() {
    const c = this.ctx;
    const t = c.currentTime;
    for (const [dt, f] of [
      [0, 1318.5],
      [0.14, 1760],
    ] as const) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = c.createGain();
      this.env(g, t + dt, 0.22, 0.005, 0.35);
      o.connect(g).connect(this.master);
      o.start(t + dt);
      o.stop(t + dt + 0.45);
    }
  }

  /** "pop" de mensaje nuevo */
  pop(high = false) {
    const c = this.ctx;
    const t = c.currentTime;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(high ? 1400 : 900, t);
    o.frequency.exponentialRampToValueAtTime(high ? 900 : 600, t + 0.08);
    const g = c.createGain();
    this.env(g, t, 0.12, 0.005, 0.12);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.2);
  }

  click() {
    const c = this.ctx;
    const t = c.currentTime;
    const s = this.src(this.white);
    const bp = c.createBiquadFilter();
    bp.type = 'highpass';
    bp.frequency.value = 2500;
    const g = c.createGain();
    this.env(g, t, 0.25, 0.001, 0.03);
    s.connect(bp).connect(g).connect(this.master);
    s.start(t);
    s.stop(t + 0.06);
  }

  /** golpe seco del auto (tironcito en el semáforo) */
  thump() {
    const c = this.ctx;
    const t = c.currentTime;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
    const g = c.createGain();
    this.env(g, t, 0.5, 0.005, 0.25);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.35);
  }

  horn(pos?: THREE.Vector3) {
    const c = this.ctx;
    const t = c.currentTime;
    const g = c.createGain();
    const lvl = pos ? 0.5 : 0.12;
    // de atrás: dos toques (piii-piiii), la propia: uno
    const beeps: [number, number][] = pos ? [[0, 0.18], [0.28, 0.7]] : [[0, 0.45]];
    g.gain.setValueAtTime(0, t);
    for (const [a, b] of beeps) {
      g.gain.setValueAtTime(0, t + a);
      g.gain.linearRampToValueAtTime(lvl, t + a + 0.02);
      g.gain.setValueAtTime(lvl, t + b);
      g.gain.linearRampToValueAtTime(0, t + b + 0.05);
    }
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = pos ? 1400 : 1800;
    const end = beeps[beeps.length - 1][1] + 0.1;
    for (const f of pos ? [380, 470] : [410, 500]) {
      const o = c.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      o.connect(lp);
      o.start(t);
      o.stop(t + end);
    }
    if (pos) lp.connect(g).connect(this.panner(pos, 6)).connect(this.master);
    else lp.connect(g).connect(this.master);
    const send = c.createGain();
    send.gain.value = 0.8;
    g.connect(send).connect(this.reverbIn);
  }

  /** estática / interferencia (el celular "se rompe") */
  staticBurst(dur: number, level = 0.3) {
    const c = this.ctx;
    const t = c.currentTime;
    const s = this.src(this.white, true);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2200;
    bp.Q.value = 0.6;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    for (let x = 0; x < dur; x += 0.03) g.gain.setValueAtTime(level * (Math.random() < 0.2 ? 0.1 : 0.4 + Math.random() * 0.6), t + x);
    g.gain.setValueAtTime(0, t + dur);
    s.connect(bp).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  /** golpe de terror: cluster disonante + respiración de ruido */
  sting() {
    const c = this.ctx;
    const t = c.currentTime;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    for (const f of [138.6, 146.8, 196, 207.7, 277.2]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = Math.random() * 30 - 15;
      o.connect(lp);
      o.start(t);
      o.stop(t + 2.5);
    }
    lp.connect(g);
    g.connect(this.master);
    g.connect(this.reverbIn);
    const s = this.src(this.white);
    const hp = c.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 600;
    const ng = c.createGain();
    this.env(ng, t, 0.18, 0.4, 1.2);
    s.connect(hp).connect(ng).connect(this.reverbIn);
    s.start(t);
    s.stop(t + 2);
  }

  /** puerta del auto: abrir (chirrido + golpe) o cerrar (portazo). Con pos suena en 3D */
  door(close = false, pos?: THREE.Vector3) {
    const c = this.ctx;
    const t = c.currentTime;
    const out = pos ? this.panner(pos, 2.5) : null;
    if (out) out.connect(this.master);
    const dest = out ?? this.master;
    if (this.play(close ? 'door_close' : 'door_open', dest, close ? 1.1 : 0.9, 0.95 + Math.random() * 0.1)) {
      if (close) this.thump();
      return;
    }
    if (!close) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(380, t);
      o.frequency.linearRampToValueAtTime(260, t + 0.5);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      bp.Q.value = 8;
      const g = c.createGain();
      this.env(g, t, 0.05, 0.1, 0.45);
      o.connect(bp).connect(g).connect(dest);
      o.start(t);
      o.stop(t + 0.6);
    }
    const s = this.src(this.white);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = close ? 260 : 600;
    const g = c.createGain();
    this.env(g, t + (close ? 0 : 0.05), close ? 0.9 : 0.25, 0.004, close ? 0.25 : 0.12);
    s.connect(lp).connect(g).connect(dest);
    s.start(t);
    s.stop(t + 0.4);
    if (close) this.thump();
  }

  /**
   * Un paso en tierra con piedritas. Con pos suena en 3D (alguien que camina);
   * sin pos son tus propios pasos.
   */
  step(pos?: THREE.Vector3, level = 0.16) {
    const c = this.ctx;
    const t = c.currentTime;
    if (this.samples.steps) {
      // grabación: 10 pasos en ripio de 0,6 s cada uno, uno al azar con un poco de variación
      let dest: AudioNode = this.master;
      if (pos) {
        dest = this.panner(pos, 1.2);
        dest.connect(this.master);
      }
      const i = Math.floor(Math.random() * 10);
      this.play('steps', dest, level * 4.2 * (0.8 + Math.random() * 0.4), 0.9 + Math.random() * 0.2, i * 0.6, 0.58);
      return;
    }
    const s = this.src(this.white);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 500 + Math.random() * 500;
    bp.Q.value = 0.9;
    const g = c.createGain();
    // talón y después la planta, con un crujido corto
    this.env(g, t, level, 0.006, 0.07);
    const g2 = c.createGain();
    this.env(g2, t + 0.07, level * 0.6, 0.01, 0.12);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    const dest = pos ? this.panner(pos, 1.2) : this.master;
    if (pos) dest.connect(this.master);
    s.connect(bp).connect(g).connect(dest);
    s.connect(hp).connect(g2).connect(dest);
    s.start(t, Math.random() * 2);
    s.stop(t + 0.3);
  }

  /** salida al mundo: en 3D si hay posición */
  private out(pos?: THREE.Vector3, ref = 1.5) {
    if (!pos) return this.master as AudioNode;
    const p = this.panner(pos, ref);
    p.connect(this.master);
    return p;
  }

  /** llave cruz / crique: un "clac" metálico corto (con chirrido si `squeal`) */
  ratchet(pos?: THREE.Vector3, squeal = false) {
    const c = this.ctx;
    const t = c.currentTime;
    const dest = this.out(pos);
    const s = this.src(this.white);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600 + Math.random() * 1400;
    bp.Q.value = 6;
    const g = c.createGain();
    this.env(g, t, 0.35, 0.002, 0.05);
    s.connect(bp).connect(g).connect(dest);
    s.start(t, Math.random() * 2);
    s.stop(t + 0.1);
    if (squeal) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(1300 + Math.random() * 300, t);
      o.frequency.linearRampToValueAtTime(900, t + 0.35);
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1800;
      f.Q.value = 10;
      const g2 = c.createGain();
      this.env(g2, t, 0.03, 0.05, 0.3);
      o.connect(f).connect(g2).connect(dest);
      o.start(t);
      o.stop(t + 0.4);
    }
  }

  /** una respiración (inhala y exhala), pegada si `pos` está cerca */
  breath(pos?: THREE.Vector3, level = 0.5) {
    const c = this.ctx;
    const t = c.currentTime;
    const dest = this.out(pos, 0.5);
    for (const [at, dur, hz] of [
      [0, 1.1, 900],
      [1.3, 1.5, 650],
    ]) {
      const s = this.src(this.white);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(hz, t + at);
      bp.frequency.linearRampToValueAtTime(hz * 1.4, t + at + dur);
      bp.Q.value = 1.2;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t + at);
      g.gain.exponentialRampToValueAtTime(level * 0.25, t + at + dur * 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
      s.connect(bp).connect(g).connect(dest);
      s.start(t + at, Math.random() * 1.5);
      s.stop(t + at + dur + 0.05);
    }
  }

  /** Tirón de la manija, con un segundo golpe seco cuando no cede. */
  latch(pos: THREE.Vector3, jammed = false) {
    const c = this.ctx;
    const dest = this.out(pos, 2.8);
    for (const delay of jammed ? [0, 0.13, 0.22] : [0]) {
      const t = c.currentTime + delay;
      const noise = this.src(this.white);
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = delay ? 760 : 1650;
      filter.Q.value = 1.8;
      const gain = c.createGain();
      this.env(gain, t, delay ? 0.43 : 0.58, 0.005, 0.09);
      noise.connect(filter).connect(gain).connect(dest);
      noise.start(t);
      noise.stop(t + 0.11);
    }
  }

  windowMotor(pos: THREE.Vector3, down: boolean) {
    const c = this.ctx;
    const t = c.currentTime;
    const motor = c.createOscillator();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    motor.type = 'triangle';
    motor.frequency.setValueAtTime(down ? 140 : 165, t);
    motor.frequency.linearRampToValueAtTime(down ? 110 : 135, t + 0.85);
    filter.frequency.value = 480;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.13, t + 0.08);
    gain.gain.linearRampToValueAtTime(0.09, t + 0.77);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.90);
    motor.connect(filter).connect(gain).connect(this.out(pos, 2));
    motor.start(t);
    motor.stop(t + 0.92);
  }

  /** las trabas de la puerta: suben y bajan */
  locks(pos?: THREE.Vector3, n = 4) {
    const c = this.ctx;
    const dest = this.out(pos, 2);
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + i * 0.22 + Math.random() * 0.05;
      const o = c.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(i % 2 ? 180 : 240, t);
      o.frequency.exponentialRampToValueAtTime(60, t + 0.05);
      const g = c.createGain();
      this.env(g, t, 0.25, 0.002, 0.06);
      o.connect(g).connect(dest);
      o.start(t);
      o.stop(t + 0.1);
    }
  }

  /** 0 = silencio total afuera (en el country), 1 = normal */
  setAmbience(k: number, secs = 2) {
    if (!this.started) return;
    this.amb.gain.setTargetAtTime(Math.max(0.0001, k), this.ctx.currentTime, secs / 3);
  }

  /** barrera de la garita bajando sola: motorcito y un golpe metálico seco al tocar el apoyo */
  barrier(pos: THREE.Vector3, dur = 2.4) {
    const c = this.ctx;
    const t = c.currentTime;
    const dest = this.out(pos, 4);
    // zumbido del motor
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t);
    o.frequency.linearRampToValueAtTime(58, t + dur);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.15);
    g.gain.setValueAtTime(0.12, t + dur - 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    // el golpe contra el apoyo: metal que vibra
    const t1 = t + dur;
    for (const [f, a] of [
      [523, 0.35],
      [1180, 0.18],
      [2210, 0.08],
    ]) {
      const m = c.createOscillator();
      m.frequency.value = f;
      const mg = c.createGain();
      this.env(mg, t1, a, 0.002, 0.9);
      m.connect(mg).connect(dest);
      m.start(t1);
      m.stop(t1 + 1);
    }
    const n = this.src(this.white);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    const ng = c.createGain();
    this.env(ng, t1, 0.5, 0.001, 0.07);
    n.connect(bp).connect(ng).connect(dest);
    n.start(t1);
    n.stop(t1 + 0.1);
    if (dest !== this.master) dest.connect(this.reverbIn);
  }

  /** golpes desde adentro del baúl */
  knock(pos?: THREE.Vector3, n = 3) {
    const c = this.ctx;
    const dest = this.out(pos, 2);
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + i * 0.42 + (i === n - 1 ? 0.25 : 0);
      const o = c.createOscillator();
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.15);
      const g = c.createGain();
      this.env(g, t, 0.9, 0.003, 0.22);
      o.connect(g).connect(dest);
      o.start(t);
      o.stop(t + 0.3);
      const s = this.src(this.white);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 500;
      const g2 = c.createGain();
      this.env(g2, t, 0.4, 0.002, 0.08);
      s.connect(lp).connect(g2).connect(dest);
      s.start(t);
      s.stop(t + 0.15);
    }
  }

  /** reventón de la rueda: explosión seca y después la goma golpeando */
  tireBang() {
    const c = this.ctx;
    const t = c.currentTime;
    const s = this.src(this.white);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    const g = c.createGain();
    this.env(g, t, 1.0, 0.002, 0.35);
    s.connect(lp).connect(g).connect(this.master);
    g.connect(this.reverbIn);
    s.start(t);
    s.stop(t + 0.5);
    const o = c.createOscillator();
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(30, t + 0.4);
    const og = c.createGain();
    this.env(og, t, 0.9, 0.003, 0.45);
    o.connect(og).connect(this.master);
    o.start(t);
    o.stop(t + 0.5);
    // flap-flap-flap de la goma, cada vez más lento
    let k = t + 0.35;
    for (let i = 0; i < 9; i++) {
      const f = this.src(this.white);
      const bp = c.createBiquadFilter();
      bp.type = 'lowpass';
      bp.frequency.value = 300;
      const fg = c.createGain();
      this.env(fg, k, 0.5 - i * 0.04, 0.004, 0.08);
      f.connect(bp).connect(fg).connect(this.master);
      f.start(k, Math.random());
      f.stop(k + 0.15);
      k += 0.13 + i * 0.05;
    }
  }

  /** susto suave (algo en el espejo) */
  lowSting() {
    const c = this.ctx;
    const t = c.currentTime;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
    for (const f of [55, 58.3, 82.4]) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(g);
      o.start(t);
      o.stop(t + 3.6);
    }
    g.connect(this.master);
    g.connect(this.reverbIn);
  }

  // ---------- lluvia ----------
  private rainRec?: { g: GainNode; f: BiquadFilterNode };
  private rain?: { hiss: GainNode; hissF: BiquadFilterNode; patter: GainNode; patterF: BiquadFilterNode; roof: GainNode };

  /** gotitas sueltas: un buffer de clicks al azar que se repite (barato, sin crear nodos por gota) */
  private patterBuffer(seconds: number, perSec: number) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      const n = Math.floor(seconds * perSec);
      for (let k = 0; k < n; k++) {
        const at = Math.floor(Math.random() * (len - 600));
        const amp = 0.15 + Math.random() * 0.6;
        const dec = 60 + Math.random() * 220;
        for (let i = 0; i < 600; i++) d[at + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / dec);
      }
    }
    return buf;
  }

  /**
   * Lluvia según dónde estés: 'car' (golpeteo en el techo, opaco), 'out' (abierta, brillante),
   * 'in' (adentro de la casa, lejana).
   */
  setRain(intensity: number, where: 'car' | 'out' | 'in', windowOpen = 0) {
    if (!this.started) return;
    const c = this.ctx;
    if (!this.rain) {
      const hiss = c.createGain();
      hiss.gain.value = 0;
      const hissF = c.createBiquadFilter();
      hissF.type = 'lowpass';
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 350;
      const s1 = this.src(this.white, true);
      s1.connect(hp).connect(hissF).connect(hiss).connect(this.master);
      s1.start();
      const patter = c.createGain();
      patter.gain.value = 0;
      const patterF = c.createBiquadFilter();
      patterF.type = 'lowpass';
      const s2 = this.src(this.patterBuffer(5, 70), true);
      s2.connect(patterF).connect(patter).connect(this.master);
      s2.start();
      const roof = c.createGain();
      roof.gain.value = 0;
      const roofF = c.createBiquadFilter();
      roofF.type = 'lowpass';
      roofF.frequency.value = 420;
      const s3 = this.src(this.brown, true);
      s3.connect(roofF).connect(roof).connect(this.master);
      s3.start();
      this.rain = { hiss, hissF, patter, patterF, roof };
    }
    const r = this.rain;
    const t = c.currentTime;
    const i = intensity;
    // la grabación de lluvia (cuando terminó de cargar) reemplaza casi todo el siseo sintetizado
    if (!this.rainRec && this.samples.rain) {
      const buf = this.samples.rain;
      const s = this.src(buf, true);
      s.loopStart = 0.06;
      s.loopEnd = buf.duration - 0.06;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(f).connect(g).connect(this.master);
      s.start(t, Math.random() * Math.min(30, s.loopEnd));
      this.rainRec = { g, f };
    }
    const rec = this.rainRec;
    if (rec) {
      const [g, hz] = where === 'car' ? [0.5, 1500] : where === 'out' ? [1.1, 14000] : [0.35, 700];
      rec.g.gain.setTargetAtTime((g + 0.35 * windowOpen) * Math.min(1, i * 1.3), t, 0.4);
      rec.f.frequency.setTargetAtTime(hz + 4200 * windowOpen, t, 0.3);
    }
    const synth = rec ? 0.35 : 1;
    const [hissG, hissHz, patG, patHz, roofG] =
      where === 'car' ? [0.05, 2200, 0.5, 2600, 0.2] : where === 'out' ? [0.11, 7500, 0.22, 9000, 0.03] : [0.025, 900, 0.12, 1400, 0.05];
    r.hiss.gain.setTargetAtTime(hissG * i * synth, t, 0.4);
    r.hissF.frequency.setTargetAtTime(hissHz, t, 0.3);
    r.patter.gain.setTargetAtTime(patG * i * i, t, 0.4);
    r.patterF.frequency.setTargetAtTime(patHz, t, 0.3);
    r.roof.gain.setTargetAtTime(roofG * i, t, 0.4);
  }

  /** trueno: crujido inicial y retumbe largo. `delay` = segundos después del relámpago */
  thunder(delay = 1.5, level = 1) {
    if (!this.started) return;
    const c = this.ctx;
    const t0 = c.currentTime + delay;
    const s = this.src(this.brown);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t0);
    lp.frequency.exponentialRampToValueAtTime(70, t0 + 4);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.9 * level, t0 + 0.08);
    g.gain.setValueAtTime(0.9 * level, t0 + 0.3);
    g.gain.exponentialRampToValueAtTime(0.35 * level, t0 + 1.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 5.5);
    s.connect(lp).connect(g).connect(this.master);
    g.connect(this.reverbIn);
    s.start(t0, Math.random());
    s.stop(t0 + 5.6);
    // crujido
    const w = this.src(this.white);
    const bp = c.createBiquadFilter();
    bp.type = 'lowpass';
    bp.frequency.value = 1800;
    const wg = c.createGain();
    this.env(wg, t0, 0.25 * level, 0.01, 0.5);
    w.connect(bp).connect(wg).connect(this.master);
    w.start(t0, Math.random());
    w.stop(t0 + 0.6);
  }

  private engineOn = true;
  /** apagar el auto (al llegar a casa) */
  engineOff() {
    if (!this.engine) return;
    this.engineOn = false;
    const t = this.ctx.currentTime;
    // el motor baja y se corta
    this.engine.o1.frequency.setTargetAtTime(18, t, 0.25);
    this.engine.o2.frequency.setTargetAtTime(9, t, 0.25);
    this.engine.gain.gain.setTargetAtTime(0, t + 0.3, 0.15);
  }

  /**
   * Música del menú del Age: si está `public/aoe/theme.mp3` (el tema oficial) suena ese;
   * si no, la versión sintetizada de abajo. Devuelve una función para cortarla.
   */
  async ageMusic(): Promise<() => void> {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}aoe/theme.mp3`);
      const type = r.headers.get('content-type') ?? '';
      if (!r.ok || type.includes('html')) throw new Error('sin tema');
      const buf = await this.ctx.decodeAudioData(await r.arrayBuffer());
      const s = this.src(buf);
      const g = this.ctx.createGain();
      g.gain.value = 0.0001;
      g.gain.exponentialRampToValueAtTime(0.8, this.ctx.currentTime + 1.2);
      s.connect(g).connect(this.master);
      s.start();
      return () => {
        g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.8);
        setTimeout(() => s.stop(), 4000);
      };
    } catch {
      return this.menuMusic();
    }
  }

  /**
   * Música medieval de menú (original: laúd punteado sobre un bordón y un tambor).
   * Devuelve una función para cortarla.
   */
  menuMusic(): () => void {
    const c = this.ctx;
    const bus = c.createGain();
    bus.gain.value = 0.0001;
    bus.gain.exponentialRampToValueAtTime(0.5, c.currentTime + 1.5);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    bus.connect(lp).connect(this.master);
    lp.connect(this.reverbIn);
    // bordón en re (quinta abierta)
    const drones: OscillatorNode[] = [];
    for (const [f, a] of [
      [73.42, 0.16],
      [110, 0.09],
      [146.83, 0.05],
    ]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const f2 = c.createBiquadFilter();
      f2.type = 'lowpass';
      f2.frequency.value = 420;
      const g = c.createGain();
      g.gain.value = a;
      o.connect(f2).connect(g).connect(bus);
      o.start();
      drones.push(o);
    }
    // melodía en re dórico a 84 bpm: [semitonos desde re, duración en negras]; -1 = silencio
    // (0 re, 2 mi, 3 fa, 5 sol, 7 la, 9 si, 10 do, 12 re)
    const D = 293.66;
    const tune: [number, number][] = [
      [7, 1], [5, 0.5], [7, 0.5], [9, 1], [7, 1],
      [5, 0.5], [3, 0.5], [2, 1], [0, 2],
      [3, 1], [5, 0.5], [7, 0.5], [10, 1], [9, 0.5], [7, 0.5],
      [5, 1], [7, 1], [2, 2],
      [12, 1], [10, 0.5], [9, 0.5], [7, 1], [5, 1],
      [3, 0.5], [5, 0.5], [7, 1], [9, 2],
      [7, 1], [5, 0.5], [3, 0.5], [2, 1], [3, 1],
      [0, 3], [-1, 1],
    ];
    const beat = 60 / 84;
    let next = c.currentTime + 1.2;
    let i = 0;
    const pluck = (f: number, t: number, dur: number) => {
      for (const [mul, type, amp] of [
        [1, 'triangle', 0.22],
        [2, 'sawtooth', 0.05],
        [3, 'sine', 0.04],
      ] as const) {
        const o = c.createOscillator();
        o.type = type;
        o.frequency.value = f * mul;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(amp, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(1.6, dur * 1.6));
        o.connect(g).connect(bus);
        o.start(t);
        o.stop(t + 1.7);
      }
    };
    const drum = (t: number, amp: number) => {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.25);
      const g = c.createGain();
      this.env(g, t, amp, 0.005, 0.35);
      o.connect(g).connect(bus);
      o.start(t);
      o.stop(t + 0.4);
    };
    let beats = 0;
    const timer = window.setInterval(() => {
      while (next < c.currentTime + 0.4) {
        const [n, len] = tune[i % tune.length];
        const dur = len * beat;
        if (n >= 0) pluck(D * Math.pow(2, n / 12), next, dur);
        // tambor: golpe fuerte en cada compás, suave en el contratiempo
        const b0 = Math.ceil(beats - 1e-6);
        for (let b = b0; b < beats + len - 1e-6; b++) drum(next + (b - beats) * beat, b % 3 === 0 ? 0.35 : 0.12);
        beats += len;
        next += dur;
        i++;
      }
    }, 100);
    return () => {
      clearInterval(timer);
      const t = c.currentTime;
      bus.gain.setTargetAtTime(0.0001, t, 0.8);
      setTimeout(() => {
        drones.forEach((o) => o.stop());
        bus.disconnect();
      }, 4000);
    };
  }

  // ---------- voces (ElevenLabs): public/voices/<id>.mp3 ----------
  private voiceCache = new Map<string, AudioBuffer | null>();

  /** reproduce la voz si existe el archivo. Devuelve la duración (0 si no hay audio). */
  async voice(id: string, pan = 0): Promise<number> {
    if (!this.started) return 0;
    let buf = this.voiceCache.get(id);
    if (buf === undefined) {
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}voices/${id}.mp3`);
        const type = r.headers.get('content-type') ?? '';
        if (!r.ok || type.includes('html')) throw new Error('sin audio');
        buf = await this.ctx.decodeAudioData(await r.arrayBuffer());
      } catch {
        buf = null;
      }
      this.voiceCache.set(id, buf);
    }
    if (!buf) return 0;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(p).connect(this.master);
    src.start();
    return buf.duration;
  }

  // ---------- radio: cumbia lejana con estática ----------
  toggleRadio() {
    this.radioOn ? this.stopRadio() : this.startRadio();
    return this.radioOn;
  }

  startRadio() {
    if (this.radio) return;
    const c = this.ctx;
    const bus = c.createGain();
    bus.gain.value = 0.5;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 0.5;
    const shaper = c.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 128 - 1) * 2;
      curve[i] = Math.tanh(x);
    }
    shaper.curve = curve;
    const gain = c.createGain();
    gain.gain.value = 0.35;
    bus.connect(shaper).connect(bp).connect(gain).connect(this.master);
    // estática de fondo
    const st = this.src(this.white, true);
    const sg = c.createGain();
    sg.gain.value = 0.05;
    st.connect(sg).connect(gain);
    st.start();
    (gain as any)._st = st;

    const bpm = 96;
    const beat = 60 / bpm;
    const bass = [110, 82.4, 110, 82.4, 98, 73.4, 98, 82.4];
    let next = c.currentTime + 0.1;
    let step = 0;
    const timer = window.setInterval(() => {
      while (next < c.currentTime + 0.3) {
        // bajo en 1 y 3, güiro en los contratiempos
        if (step % 2 === 0) {
          const o = c.createOscillator();
          o.type = 'triangle';
          o.frequency.value = bass[(step / 2) % bass.length] * 2;
          const g = c.createGain();
          this.env(g, next, 0.6, 0.01, beat * 0.8);
          o.connect(g).connect(bus);
          o.start(next);
          o.stop(next + beat);
        }
        for (const off of [0.5, 0.75]) {
          const s = this.src(this.white);
          const hp = c.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 5000;
          const g = c.createGain();
          this.env(g, next + beat * off, 0.25, 0.005, 0.06);
          s.connect(hp).connect(g).connect(bus);
          s.start(next + beat * off, Math.random());
          s.stop(next + beat * off + 0.1);
        }
        // acorde de teclado en contratiempo
        if (step % 2 === 1) {
          for (const f of [440, 523.3, 659.3]) {
            const o = c.createOscillator();
            o.type = 'square';
            o.frequency.value = f * (step % 8 > 4 ? 0.89 : 1);
            const g = c.createGain();
            this.env(g, next + beat * 0.5, 0.05, 0.01, 0.15);
            o.connect(g).connect(bus);
            o.start(next + beat * 0.5);
            o.stop(next + beat);
          }
        }
        next += beat;
        step++;
      }
    }, 80);
    this.radio = { gain, timer, bus };
    this.radioOn = true;
  }

  stopRadio() {
    if (!this.radio) return;
    clearInterval(this.radio.timer);
    (this.radio.gain as any)._st?.stop();
    this.radio.gain.disconnect();
    this.radio = undefined;
    this.radioOn = false;
  }

  /** la radio se corta sola a estática un rato */
  radioGlitch(dur: number) {
    if (!this.radio) return;
    const t = this.ctx.currentTime;
    this.radio.bus.gain.setValueAtTime(0, t);
    this.radio.bus.gain.setValueAtTime(0.5, t + dur);
    this.staticBurst(dur, 0.15);
  }

  updateListener(cam: THREE.Camera) {
    if (!this.started) return;
    const L = this.ctx.listener;
    cam.getWorldPosition(this.v);
    cam.getWorldDirection(this.f);
    cam.getWorldQuaternion(this.q);
    this.u.set(0, 1, 0).applyQuaternion(this.q);
    if (L.positionX) {
      const t = this.ctx.currentTime;
      L.positionX.setValueAtTime(this.v.x, t);
      L.positionY.setValueAtTime(this.v.y, t);
      L.positionZ.setValueAtTime(this.v.z, t);
      L.forwardX.setValueAtTime(this.f.x, t);
      L.forwardY.setValueAtTime(this.f.y, t);
      L.forwardZ.setValueAtTime(this.f.z, t);
      L.upX.setValueAtTime(this.u.x, t);
      L.upY.setValueAtTime(this.u.y, t);
      L.upZ.setValueAtTime(this.u.z, t);
    } else {
      L.setPosition(this.v.x, this.v.y, this.v.z);
      L.setOrientation(this.f.x, this.f.y, this.f.z, this.u.x, this.u.y, this.u.z);
    }
  }
}
