import { screen, hint, subtitle, fade, aiming, card } from './store';

interface Props {
  onStart: () => void;
  onResume: () => void;
}

export function App({ onStart, onResume }: Props) {
  const s = screen.value;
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
          {aiming.value && <div class={`crosshair ${hint.value ? 'active' : ''}`} />}
          {hint.value && <div class="hint">{hint.value}</div>}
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
          <p class="warn">
            🎧 Ponete auriculares. Jugá solo. Jugá a oscuras.
            <br />
            Contiene sonidos fuertes, luces que parpadean y sustos.
          </p>
          <p class="controls">
            <b>W</b> avanzar · <b>S</b> retroceder · <b>Mouse</b> mirar · <b>Click</b> usar · <b>Click derecho</b> guardar celular · <b>Esc</b> pausa
            <br />
            A pie: <b>WASD</b> caminar · <b>Shift</b> correr · <b>F</b> linterna
            <br />
            Con el celular: el <b>mouse</b> mueve el dedo · <b>Click</b> toca · <b>Backspace</b> atrás · <b>1-2-3</b> respuestas rápidas
          </p>
        </div>
      )}

      {s === 'paused' && (
        <div class="overlay" onClick={onResume}>
          <h2>Pausa</h2>
          <p>Click para seguir</p>
        </div>
      )}

      {s === 'end' && (
        <div class="overlay">
          <h2>Fin</h2>
          <p>Diego llegó. Los pibes ya se estaban peleando.</p>
          <p class="tag">Prototipo · Próximamente: cambiar la rueda (y lo que pasa mientras tanto)</p>
          <p class="credits">
            Modelos (CC BY 4.0, Sketchfab): «2009 Skoda Superb» por BHP3D · «Person» por scanontherun
            <br />
            Voces: ElevenLabs · Hecho con three.js y Preact
          </p>
          <button onClick={() => location.reload()}>Jugar de nuevo</button>
        </div>
      )}
    </>
  );
}
