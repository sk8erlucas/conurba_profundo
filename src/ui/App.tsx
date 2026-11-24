import { screen, hint, subtitle, fade } from './store';

interface Props {
  onStart: () => void;
  onResume: () => void;
}

export function App({ onStart, onResume }: Props) {
  const s = screen.value;
  return (
    <>
      <div class="fade" style={{ opacity: s === 'title' ? 0.35 : fade.value }} />
      {s === 'playing' && (
        <>
          <div class={`crosshair ${hint.value ? 'active' : ''}`} />
          {hint.value && <div class="hint">{hint.value}</div>}
        </>
      )}
      {subtitle.value && s !== 'title' && <div class="subtitle">{subtitle.value}</div>}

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
            Con el celular: <b>mové el mouse</b>, <b>rueda</b> o <b>1-2-3</b> para elegir · <b>Click</b> o <b>Enter</b> para enviar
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
          <h2>Continuará…</h2>
          <p>Fin del prototipo · Escena 1</p>
          <button onClick={() => location.reload()}>Jugar de nuevo</button>
        </div>
      )}
    </>
  );
}
