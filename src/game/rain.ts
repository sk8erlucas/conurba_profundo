import * as THREE from 'three';

const N = 2200;
/** caja alrededor de la cámara donde caen las gotas (m) */
const BOX = new THREE.Vector3(26, 12, 26);

/**
 * Lluvia: líneas que caen alrededor de la cámara, todo calculado en el shader
 * (un solo draw call, nada se actualiza en la CPU por gota).
 * Las gotas no caen adentro de las "cajas secas" (el auto, la casa).
 * `target` es la intensidad buscada (0 = nada, 1 = diluvio); `intensity` la sigue despacio.
 */
export class Rain {
  intensity = 0;
  target = 0;
  /** qué tan mojado está el piso: sube con la lluvia y baja muy despacio */
  wet = 0;
  private mat: THREE.ShaderMaterial;
  private mesh: THREE.LineSegments;
  private flashT = -1;
  private flashSeq: number[] = [];
  /** luz ambiente sin relámpagos (en el country sube un poco) */
  hemiBase: number;

  constructor(
    scene: THREE.Scene,
    private hemi: THREE.HemisphereLight,
  ) {
    this.hemiBase = hemi.intensity;
    const seed = new Float32Array(N * 2 * 4);
    const tail = new Float32Array(N * 2);
    const pos = new Float32Array(N * 2 * 3);
    for (let i = 0; i < N; i++) {
      const s = [Math.random(), Math.random(), Math.random(), Math.random()];
      for (let k = 0; k < 2; k++) {
        seed.set(s, (i * 2 + k) * 4);
        tail[i * 2 + k] = k;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    geo.setAttribute('tail', new THREE.BufferAttribute(tail, 1));
    const dry = () => ({ value: new THREE.Matrix4() });
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uCenter: { value: new THREE.Vector3() },
        uBox: { value: BOX },
        uLight: { value: 0 },
        uDry0: dry(),
        uDry0Min: { value: new THREE.Vector3(1, 1, 1) },
        uDry0Max: { value: new THREE.Vector3(-1, -1, -1) },
        uDry1: dry(),
        uDry1Min: { value: new THREE.Vector3(1, 1, 1) },
        uDry1Max: { value: new THREE.Vector3(-1, -1, -1) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime, uIntensity;
        uniform vec3 uCenter, uBox;
        uniform mat4 uDry0, uDry1;
        uniform vec3 uDry0Min, uDry0Max, uDry1Min, uDry1Max;
        attribute vec4 seed;
        attribute float tail;
        varying float vA;
        bool inside(mat4 m, vec3 mn, vec3 mx, vec3 p) {
          vec3 l = (m * vec4(p, 1.0)).xyz;
          return all(greaterThan(l, mn)) && all(lessThan(l, mx));
        }
        void main() {
          // cuántas gotas hay depende de la intensidad
          if (seed.w > uIntensity) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return; }
          float speed = 9.0 + seed.z * 4.0;
          vec3 p;
          // en X y Z las gotas quedan fijas en el mundo (se repiten en una grilla del tamaño de la caja)
          p.x = uCenter.x + mod(seed.x * uBox.x - uCenter.x, uBox.x) - uBox.x * 0.5;
          p.z = uCenter.z + mod(seed.y * uBox.z - uCenter.z, uBox.z) - uBox.z * 0.5;
          float base = max(0.0, uCenter.y - 4.0);
          p.y = base + mod(seed.z * 97.0 * uBox.y - uTime * speed, uBox.y);
          // un poco de viento
          p.x += p.y * 0.07;
          vec3 head = p;
          float len = 0.28 + seed.z * 0.25;
          p.y += tail * len;
          p.x += tail * len * 0.07;
          if (head.y < 0.0 || inside(uDry0, uDry0Min, uDry0Max, head) || inside(uDry1, uDry1Min, uDry1Max, head)) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return;
          }
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = length(head - uCenter);
          // las de cerca se ven, las de lejos se pierden
          vA = (1.0 - tail) * (1.0 - smoothstep(4.0, 12.0, d)) * smoothstep(0.25, 0.9, d);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLight;
        varying float vA;
        void main() {
          vec3 c = mix(vec3(0.42, 0.45, 0.5), vec3(2.2, 2.3, 2.6), uLight);
          gl_FragColor = vec4(c, vA * (0.32 + uLight * 0.4));
        }`,
    });
    this.mesh = new THREE.LineSegments(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** caja seca (0 o 1): `obj` da la orientación; min/max en coordenadas locales */
  setDry(slot: 0 | 1, obj: THREE.Object3D | null, min?: THREE.Vector3, max?: THREE.Vector3) {
    const u = this.mat.uniforms;
    const k = `uDry${slot}`;
    if (!obj) {
      u[k + 'Min'].value.set(1, 1, 1);
      u[k + 'Max'].value.set(-1, -1, -1);
      return;
    }
    obj.updateMatrixWorld(true);
    (u[k].value as THREE.Matrix4).copy(obj.matrixWorld).invert();
    u[k + 'Min'].value.copy(min);
    u[k + 'Max'].value.copy(max);
  }

  /** relámpago: la escena se ilumina un instante, dos o tres veces */
  flash() {
    this.flashT = 0;
    this.flashSeq = [0, 0.07, 0.16, 0.22, 0.34 + Math.random() * 0.2, 0.42 + Math.random() * 0.2];
  }

  update(dt: number, time: number, camera: THREE.Camera, dry0?: THREE.Object3D) {
    this.intensity += (this.target - this.intensity) * Math.min(1, dt * 0.35);
    if (Math.abs(this.target - this.intensity) < 0.002) this.intensity = this.target;
    this.wet = this.intensity > this.wet ? this.wet + (this.intensity - this.wet) * Math.min(1, dt * 0.08) : this.wet - dt * 0.002;
    this.wet = Math.max(0, Math.min(1, this.wet));
    const u = this.mat.uniforms;
    u.uTime.value = time;
    u.uIntensity.value = this.intensity;
    camera.getWorldPosition(u.uCenter.value);
    // la caja del auto se mueve con el auto
    if (dry0) {
      dry0.updateMatrixWorld();
      (u.uDry0.value as THREE.Matrix4).copy(dry0.matrixWorld).invert();
    }
    this.mesh.visible = this.intensity > 0.01;

    let light = 0;
    if (this.flashT >= 0) {
      this.flashT += dt;
      const s = this.flashSeq;
      // pares [prende, apaga]
      for (let i = 0; i + 1 < s.length; i += 2) if (this.flashT >= s[i] && this.flashT < s[i + 1]) light = i === 0 ? 1 : 0.6;
      if (this.flashT > s[s.length - 1]) this.flashT = -1;
    }
    u.uLight.value = light;
    this.hemi.intensity = this.hemiBase + light * 7;
  }
}
