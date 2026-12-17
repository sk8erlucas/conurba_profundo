import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/** Grano de película + viñeta + aberración cromática. `boost` sube todo (estática / sustos). */
const FilmShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    time: { value: 0 },
    amount: { value: 0.025 },
    vignette: { value: 0.5 },
    boost: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float amount; uniform float vignette; uniform float boost;
    varying vec2 vUv;
    float rand(vec2 co){ return fract(sin(dot(co, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      // salto horizontal en sustos
      if (boost > 0.0) {
        float band = step(0.985 - boost * 0.05, rand(vec2(floor(uv.y * 40.0), floor(time * 20.0))));
        uv.x += band * (rand(vec2(time, uv.y)) - 0.5) * 0.08 * boost;
      }
      vec2 d = uv - 0.5;
      float r2 = dot(d, d);
      float ca = 0.0005 + boost * 0.012;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + d * ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - d * ca).b;
      float n = rand(uv * vec2(1931.0, 1093.0) + fract(time * 7.3) * 91.0) - 0.5;
      col += n * (amount + boost * 0.3);
      col *= 1.0 - vignette * smoothstep(0.1, 0.75, r2 * 2.0);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class Post {
  composer: EffectComposer;
  film: ShaderPass;
  boost = 0;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const size = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    // MSAA en el render target: con post-proceso, el antialias del canvas no sirve
    const rt = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    // Un target propio se interpreta como tamaño lógico; corregirlo antes de agregar los pases.
    this.composer.setSize(size.x, size.y);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(new UnrealBloomPass(size, 0.4, 0.5, 0.82));
    this.composer.addPass(new OutputPass());
    this.film = new ShaderPass(FilmShader);
    this.composer.addPass(this.film);
  }

  setSize(w: number, h: number) {
    this.composer.setSize(w, h);
  }

  setPixelRatio(pr: number) {
    this.composer.setPixelRatio(pr);
  }

  render(time: number) {
    this.film.uniforms.time.value = time;
    this.film.uniforms.boost.value = this.boost;
    this.composer.render();
  }
}
