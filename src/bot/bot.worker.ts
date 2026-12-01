import { chooseMove, type BotLevel } from './ai';
import type { GameId } from '../games/types';

self.onmessage = (e: MessageEvent<{ id: GameId; state: unknown; level: BotLevel; req: number }>) => {
  const { id, state, level, req } = e.data;
  const move = chooseMove(id, state, level);
  (self as unknown as Worker).postMessage({ req, move });
};
