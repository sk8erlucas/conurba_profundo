import * as THREE from 'three';

export type TurnDir = 'izquierda' | 'derecha';

export interface Corner {
  /** distancia sobre el camino hasta la mitad de la curva */
  s: number;
  dir: TurnDir;
  /** calle a la que dobla */
  street: string;
}

/**
 * Recorrido "sobre rieles". El auto solo avanza/retrocede por este camino
 * y dobla solo. Coordenadas XZ en metros; el auto arranca mirando hacia -Z.
 */
// El último tramo del barrio y el acceso comparten eje y sentido.
export const COUNTRY_JOIN = { x: 20, z: -455 };
export const COUNTRY_APPROACH = 185;
export const COUNTRY_JOIN_OVERLAP = 3;
export const PUNCTURE_BUFFER = 118;

const BARRIO: [number, number][] = [
  [0, 8],
  [0, -110],
  [90, -110],
  [90, -230],
  [20, -230],
  [COUNTRY_JOIN.x, COUNTRY_JOIN.z - COUNTRY_JOIN_OVERLAP],
];

const BARRIO_STREETS = ['Av. Los Ceibos', 'Calle Las Tunas', 'Pasaje 1532', 'Calle Sin Nombre', 'Calle El Ombú'];
export const DESTINATION = 'Country Los Alerces';

const RADIUS = 10;

/** otro recorrido (por ejemplo, adentro del country) */
export interface PathOpts {
  points: [number, number][];
  /** nombre de cada tramo (uno más que las curvas) */
  streets: string[];
  /** radio de cada curva (por defecto 10 m) */
  radii?: number[];
  destination: string;
  /** metros que faltan después del final del recorrido (para el GPS) */
  extra?: number;
}

export class RoadPath {
  curve = new THREE.CurvePath<THREE.Vector3>();
  length: number;
  corners: Corner[] = [];
  /** fin del asfalto (después de la primera curva es todo tierra) */
  asphaltEnd: number;
  /** cruce del semáforo */
  readonly intersectionZ = -6;
  readonly crossWidth = 7;
  /** dónde frena el auto con el semáforo en rojo */
  readonly stopS = 8.2;
  readonly startS = 6.4;
  /** puntos cada 2 m para chequear que las casas no pisen la calle */
  samples: THREE.Vector3[] = [];
  /** polilínea para el mapa del GPS */
  polyline: THREE.Vector3[] = [];
  readonly streets: string[];
  readonly destination: string;
  /** Distancia adicional fuera del recorrido anunciado por el GPS. */
  readonly extra: number;

  constructor(opts?: PathOpts) {
    const POINTS = opts?.points ?? BARRIO;
    const STREETS = (this.streets = opts?.streets ?? BARRIO_STREETS);
    this.destination = opts?.destination ?? DESTINATION;
    this.extra = opts?.extra ?? 0;
    const v = (p: [number, number]) => new THREE.Vector3(p[0], 0, p[1]);
    let prev = v(POINTS[0]);
    let acc = 0;
    for (let i = 1; i < POINTS.length - 1; i++) {
      const corner = v(POINTS[i]);
      const dirIn = corner.clone().sub(v(POINTS[i - 1])).normalize();
      const dirOut = v(POINTS[i + 1]).sub(corner).normalize();
      const R = opts?.radii?.[i - 1] ?? RADIUS;
      const a = corner.clone().addScaledVector(dirIn, -R);
      const b = corner.clone().addScaledVector(dirOut, R);
      const line = new THREE.LineCurve3(prev, a);
      const arc = new THREE.QuadraticBezierCurve3(a, corner, b);
      this.curve.add(line);
      this.curve.add(arc);
      acc += line.getLength();
      const arcLen = arc.getLength();
      const cross = dirIn.x * dirOut.z - dirIn.z * dirOut.x;
      this.corners.push({ s: acc + arcLen / 2, dir: cross > 0 ? 'derecha' : 'izquierda', street: STREETS[i] });
      acc += arcLen;
      prev = b;
    }
    this.curve.add(new THREE.LineCurve3(prev, v(POINTS[POINTS.length - 1])));
    this.length = this.curve.getLength();
    // en el country es todo asfalto
    this.asphaltEnd = opts ? Infinity : this.corners[0].s - RADIUS;

    for (let s = 0; s <= this.length; s += 2) this.samples.push(this.pointAt(s));
    // la calle transversal del semáforo también cuenta
    if (!opts) for (let x = -70; x <= 70; x += 2) this.samples.push(new THREE.Vector3(x, 0, this.intersectionZ));
    for (let s = 0; s <= this.length; s += 4) this.polyline.push(this.pointAt(s));
  }

  get punctureS() {
    return this.length - PUNCTURE_BUFFER;
  }

  private u(s: number) {
    return THREE.MathUtils.clamp(s / this.length, 0, 1);
  }
  pointAt(s: number, target = new THREE.Vector3()) {
    return target.copy(this.curve.getPointAt(this.u(s)));
  }
  tangentAt(s: number, target = new THREE.Vector3()) {
    return target.copy(this.curve.getTangentAt(this.u(s))).setY(0).normalize();
  }
  /** vector hacia la derecha del sentido de marcha */
  rightAt(s: number, target = new THREE.Vector3()) {
    const t = this.tangentAt(s);
    return target.set(-t.z, 0, t.x);
  }
  yawAt(s: number) {
    const t = this.tangentAt(s);
    return Math.atan2(-t.x, -t.z);
  }
  streetAt(s: number) {
    let i = 0;
    while (i < this.corners.length && s > this.corners[i].s) i++;
    return this.streets[i];
  }
  /** distancia mínima de un punto XZ a la calle (centro) */
  distToRoad(p: THREE.Vector3) {
    let m = Infinity;
    for (const q of this.samples) {
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const d = dx * dx + dz * dz;
      if (d < m) m = d;
    }
    return Math.sqrt(m);
  }
}
