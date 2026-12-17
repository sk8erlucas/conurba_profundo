import { useState } from 'preact/hooks';
import { screen, hint, hintAction, subtitle, fade, aiming, card, progress, help } from './store';

/** manito: la mira cuando apunta a algo que se puede usar */
function Hand() {
  return (
    <svg class="hand" viewBox="0 0 24 24" width="30" height="30">
      <path
        d="M9 2.6a1.5 1.5 0 0 1 3 0V11h.4V9.6a1.5 1.5 0 0 1 3 0V11h.4v-.4a1.5 1.5 0 0 1 3 0V12h.1a1.4 1.4 0 0 1 2.8 0v4.4c0 3.6-2.9 6.6-6.5 6.6h-2.1c-2.1 0-3.7-.9-4.9-2.6l-3.6-4.9a1.5 1.5 0 0 1 2.4-1.8L9 15.4z"
        fill="#f4efe4"
        stroke="#000"
        stroke-width="1.1"
        stroke-linejoin="round"
      />
    </svg>
  );
}

/** mouse chiquito con el botón izquierdo marcado (titila si hay que mantenerlo) */
function Mouse({ hold }: { hold: boolean }) {
  return (
    <svg class={`mouse ${hold ? 'hold' : ''}`} viewBox="0 0 16 24" width="15" height="22">
      <path class="btn" d="M7.6 1.3C4 1.5 1.3 4.3 1.3 8v2.2h6.3z" />
      <rect x="1" y="1" width="14" height="22" rx="7" fill="none" stroke="#f2ede2" stroke-width="1.4" />
      <path d="M8 1v9.2M1 10.2h14" stroke="#f2ede2" stroke-width="1.2" fill="none" />
    </svg>
  );
}

interface Props {
  onStart: () => void;
  onResume: () => void;
  onVolume: (value: number) => void;
  onBrightness: (value: number) => void;
  initialBrightness: number;
}

export function RendererUnavailable() {
  return (
    <div class="overlay unavailable" role="alert">
      <p class="eyebrow">CONURBA PROFUNDO</p>
      <h1>No se pudo iniciar el juego</h1>
      <p>Este navegador no pudo iniciar WebGL, necesario para mostrar el juego.</p>
      <p>Probá activar la aceleración gráfica o abrirlo en otro navegador actualizado.</p>
      <button onClick={() => location.reload()}>Reintentar</button>
    </div>
  );
}

export function App({ onStart, onResume, onVolume, onBrightness, initialBrightness }: Props) {
  const s = screen.value;
  const [volume, setVolume] = useState(0.9);
  const [brightness, setBrightness] = useState(initialBrightness);
  const settings = (
    <div class="settings" aria-label="Ajustes">
      <label>Volumen <span>{Math.round(volume * 100)}%</span>
        <input type="range" min="0" max="1" step="0.05" value={volume} onInput={(e) => {
          const value = Number(e.currentTarget.value);
          setVolume(value);
          onVolume(value);
        }} />
      </label>
      <label>Brillo <span>{Math.round(brightness * 100)}%</span>
        <input type="range" min="0.7" max="1.7" step="0.05" value={brightness} onInput={(e) => {
          const value = Number(e.currentTarget.value);
          setBrightness(value);
          onBrightness(value);
        }} />
      </label>
    </div>
  );
  return (
    <>
      <div class="fade" style={{ opacity: s === 'title' ? 0.35 : fade.value }} />
      {card.value && s !== 'title' && (
        <div class="card" key={card.value}>
          {card.value}
        </div>
      )}
      {s === 'playing' && (
        <>
          {aiming.value && (hintAction.value ? <Hand /> : <div class={`crosshair ${hint.value ? 'active' : ''}`} />)}
          {hint.value && (
            <div class="hint">
              {hintAction.value && <Mouse hold={hintAction.value === 'hold'} />}
              {hint.value}
            </div>
          )}
          {progress.value !== null && (
            <div class="progress">
              <div style={{ width: `${Math.round(progress.value * 100)}%` }} />
            </div>
          )}
          {help.value && <div class="help">{help.value}</div>}
        </>
      )}
      {subtitle.value && s !== 'title' && (
        <div class={`subtitle ${subtitle.value.speaker ? 'sp-' + subtitle.value.speaker.toLowerCase() : ''}`}>
          {subtitle.value.speaker && <b class="speaker">{subtitle.value.speaker}: </b>}
          {subtitle.value.text}
        </div>
      )}

      {s === 'title' && (
        <div class="overlay title">
          <h1>
            CONURBA
            <br />
            PROFUNDO
          </h1>
          <p class="tag">23:12 · en algún lugar del conurbano</p>
          <button onClick={onStart}>Arrancar</button>
          {settings}
          <p class="warn">
            🎧 Ponete auriculares. Jugá solo. Jugá a oscuras.
            <br />
            Contiene sonidos fuertes, luces que parpadean y sustos.
          </p>
          <p class="controls">
            <b>W</b> avanzar · <b>S</b> retroceder · <b>Mouse</b> mirar · <b>Click</b> usar · <b>Click derecho</b> guardar celular · <b>H</b> pista · <b>Esc</b> pausa
            <br />
            A pie: <b>WASD</b> caminar · <b>Shift</b> correr · <b>F</b> linterna · <b>C</b> mirar el celular
            <br />
            Con el celular: el <b>mouse</b> mueve el dedo · <b>Click</b> toca · <b>Backspace</b> atrás · <b>1-2-3</b> respuestas rápidas
          </p>
        </div>
      )}

      {s === 'paused' && (
        <div class="overlay">
          <h2>Pausa</h2>
          {settings}
          <p class="controls">Al volver: H para una pista · Esc para pausar</p>
          <button onClick={onResume}>Seguir jugando</button>
        </div>
      )}

      {s === 'end' && (
        <div class="overlay">
          <h2>Fin</h2>
          <p>Diego llegó. Los pibes ya se estaban peleando.</p>
          <p class="tag">Una noche larga. Una partida pendiente.</p>
          <p class="credits">
            Modelos (CC BY 4.0, Sketchfab): «2009 Skoda Superb» por BHP3D · «Person» por scanontherun
            <br />
            Sonidos (Freesound): «Gravel Steps» por sunboy (CC BY 4.0) · «Car Door Close 06» por PNMCarrieRailfan (CC BY-NC 4.0) · puerta y lluvia CC0
            <br />
            Texturas: Poly Haven (CC0)
            <br />
            Voces: ElevenLabs · Hecho con three.js y Preact
            <br />
            Age of Empires II: Definitive Edition © Microsoft Corporation. Hecho bajo las «Game Content Usage Rules» de Microsoft; sin relación ni aval de Microsoft.
          </p>
          <button onClick={() => location.reload()}>Jugar de nuevo</button>
        </div>
      )}
    </>
  );
}
