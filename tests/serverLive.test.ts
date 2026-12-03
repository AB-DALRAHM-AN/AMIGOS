import { describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { startAmigosServer } from '../server/index';
import type { ServerMessage } from '../server/protocol';

function waitForMsg(ws: WebSocket, predicate: (m: ServerMessage) => boolean): Promise<ServerMessage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for WS message')), 4000);
    const onMsg = (raw: Buffer) => {
      const msg = JSON.parse(raw.toString('utf8')) as ServerMessage;
      if (predicate(msg)) {
        clearTimeout(timer);
        ws.off('message', onMsg);
        resolve(msg);
      }
    };
    ws.on('message', onMsg);
  });
}

describe('Live Signaling & Lobby WebSocket Server', () => {
  it('creates room, joins peer, readies both, starts match, and relays packets', async () => {
    const srv = await startAmigosServer(0, '127.0.0.1');
    const c1 = new WebSocket(`ws://127.0.0.1:${srv.port}`);
    const c2 = new WebSocket(`ws://127.0.0.1:${srv.port}`);

    try {
      await Promise.all([
        new Promise<void>((res) => c1.once('open', () => res())),
        new Promise<void>((res) => c2.once('open', () => res())),
      ]);

      const c1RoomP = waitForMsg(c1, (m) => m.type === 'room_state');
      c1.send(JSON.stringify({ type: 'create_room', playerName: 'Tamer' }));
      const c1Room = (await c1RoomP) as Extract<ServerMessage, { type: 'room_state' }>;
      expect(c1Room.yourSide).toBe('p1');

      const c2JoinedP = waitForMsg(c2, (m) => m.type === 'room_state' && m.players.length === 2);
      c2.send(JSON.stringify({ type: 'join_room', roomCode: c1Room.roomCode, playerName: 'Salah' }));
      const c2Joined = (await c2JoinedP) as Extract<ServerMessage, { type: 'room_state' }>;
      expect(c2Joined.yourSide).toBe('p2');

      const matchStart1 = waitForMsg(c1, (m) => m.type === 'match_start');
      const matchStart2 = waitForMsg(c2, (m) => m.type === 'match_start');
      c1.send(JSON.stringify({ type: 'ready', ready: true }));
      c2.send(JSON.stringify({ type: 'ready', ready: true }));

      const [ms1, ms2] = (await Promise.all([matchStart1, matchStart2])) as [
        Extract<ServerMessage, { type: 'match_start' }>,
        Extract<ServerMessage, { type: 'match_start' }>,
      ];
      expect(ms1.seed).toBe(ms2.seed);

      const relayP = waitForMsg(c2, (m) => m.type === 'relay_packet');
      c1.send(JSON.stringify({ type: 'relay_packet', dataB64: 'AQAAAA==' }));
      const relayed = (await relayP) as Extract<ServerMessage, { type: 'relay_packet' }>;
      expect(relayed.dataB64).toBe('AQAAAA==');
    } finally {
      c1.terminate();
      c2.terminate();
      await srv.close();
    }
  });
});
