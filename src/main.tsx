import { render } from 'preact';
import { App } from './ui/App';
import { Game } from './game/Game';
import './style.css';

const game = new Game(document.getElementById('game')!);
render(<App onStart={() => game.start()} onResume={() => game.resume()} />, document.getElementById('ui')!);

// acceso desde la consola para probar cosas
(window as any).game = game;
