import { render } from 'preact';
import { App, RendererUnavailable } from './ui/App';
import { Game, RendererUnavailableError } from './game/Game';
import './style.css';

try {
  const game = new Game(document.getElementById('game')!);
  render(<App onStart={() => game.start()} onResume={() => game.resume()} onVolume={(v) => game.setVolume(v)} onBrightness={(v) => game.setBrightness(v)} initialBrightness={game.renderer.toneMappingExposure} />, document.getElementById('ui')!);

  // acceso desde la consola para probar cosas
  (window as any).game = game;
} catch (error) {
  if (!(error instanceof RendererUnavailableError)) throw error;
  render(<RendererUnavailable />, document.getElementById('ui')!);
}
