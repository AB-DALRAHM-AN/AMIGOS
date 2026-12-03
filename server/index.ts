import { pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import type { CharacterId, PaletteId, RulesetId } from '../src/types/game';
import { ClientMessageSchema, type RoomPlayerInfo, type ServerMessage } from './protocol';

interface ClientConn {
  readonly ws: WebSocket;
  name: string;
  roomCode: string | null;
  side: 'p1' | 'p2' | 'spectator' | null;
  charId: CharacterId;
  palette: PaletteId;
  ready: boolean;
  msgWindowStart: number;
  msgCount: number;
}

interface RoomState {
  readonly code: string;
  stageIdx: number;
  ruleset: RulesetId;
  p1: ClientConn | null;
  p2: ClientConn | null;
  spectators: ClientConn[];
}

function sendMsg(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export interface AmigosServerHandle {
  readonly port: number;
  close(): Promise<void>;
}

export function startAmigosServer(
  port = Number(process.env.PORT) || 8787,
  host = process.env.HOST || '0.0.0.0'
): Promise<AmigosServerHandle> {
  return new Promise((resolve) => {
    const wss = new WebSocketServer({ port, host });
    const rooms = new Map<string, RoomState>();
    const quickQueue: ClientConn[] = [];
    const conns = new Map<WebSocket, ClientConn>();

    function broadcastRoomState(room: RoomState): void {
      const players: RoomPlayerInfo[] = [];
      if (room.p1) {
        players.push({ side: 'p1', name: room.p1.name, charId: room.p1.charId, palette: room.p1.palette, ready: room.p1.ready });
      }
      if (room.p2) {
        players.push({ side: 'p2', name: room.p2.name, charId: room.p2.charId, palette: room.p2.palette, ready: room.p2.ready });
      }
      for (const sp of room.spectators) {
        players.push({ side: 'spectator', name: sp.name, charId: sp.charId, palette: sp.palette, ready: false });
      }

      const targets = [room.p1, room.p2, ...room.spectators].filter((c): c is ClientConn => c !== null);
      for (const c of targets) {
        sendMsg(c.ws, {
          type: 'room_state',
          roomCode: room.code,
          yourSide: c.side ?? 'spectator',
          stageIdx: room.stageIdx,
          ruleset: room.ruleset,
          players,
        });
      }
    }

    function maybeStartMatch(room: RoomState): void {
      if (!room.p1 || !room.p2 || !room.p1.ready || !room.p2.ready) return;
      const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
      const payload: ServerMessage = {
        type: 'match_start',
        seed,
        stageIdx: room.stageIdx,
        ruleset: room.ruleset,
        p1Char: room.p1.charId,
        p2Char: room.p2.charId,
        p1Palette: room.p1.palette,
        p2Palette: room.p2.palette,
      };
      const targets = [room.p1, room.p2, ...room.spectators].filter((c): c is ClientConn => c !== null);
      for (const c of targets) {
        sendMsg(c.ws, payload);
      }
    }

    function removeFromQueue(conn: ClientConn): void {
      const idx = quickQueue.indexOf(conn);
      if (idx !== -1) quickQueue.splice(idx, 1);
    }

    function leaveCurrentRoom(conn: ClientConn): void {
      removeFromQueue(conn);
      if (!conn.roomCode) return;
      const room = rooms.get(conn.roomCode);
      const oldSide = conn.side;
      conn.roomCode = null;
      conn.side = null;
      conn.ready = false;
      if (!room) return;

      if (room.p1 === conn) room.p1 = null;
      else if (room.p2 === conn) room.p2 = null;
      else room.spectators = room.spectators.filter((s) => s !== conn);

      if (!room.p1 && !room.p2 && room.spectators.length === 0) {
        rooms.delete(room.code);
        return;
      }

      const targets = [room.p1, room.p2, ...room.spectators].filter((c): c is ClientConn => c !== null);
      for (const c of targets) {
        if (oldSide) sendMsg(c.ws, { type: 'peer_left', side: oldSide });
      }
      broadcastRoomState(room);
    }

    wss.on('connection', (ws: WebSocket) => {
      const conn: ClientConn = {
        ws,
        name: 'Amigo',
        roomCode: null,
        side: null,
        charId: 'tamer',
        palette: 'default',
        ready: false,
        msgWindowStart: Date.now(),
        msgCount: 0,
      };
      conns.set(ws, conn);

      ws.on('message', (raw) => {
        const now = Date.now();
        if (now - conn.msgWindowStart > 1000) {
          conn.msgWindowStart = now;
          conn.msgCount = 0;
        }
        conn.msgCount++;
        if (conn.msgCount > 200) return;

        let parsed: unknown;
        try {
          parsed = JSON.parse(raw.toString('utf8')) as unknown;
        } catch {
          sendMsg(ws, { type: 'error', message: 'Invalid JSON payload' });
          return;
        }

        const res = ClientMessageSchema.safeParse(parsed);
        if (!res.success) {
          sendMsg(ws, { type: 'error', message: 'Invalid message schema' });
          return;
        }
        const msg = res.data;

        switch (msg.type) {
          case 'create_room': {
            leaveCurrentRoom(conn);
            conn.name = msg.playerName;
            let code = makeRoomCode();
            while (rooms.has(code)) code = makeRoomCode();
            const room: RoomState = {
              code,
              stageIdx: 0,
              ruleset: 'classic',
              p1: conn,
              p2: null,
              spectators: [],
            };
            rooms.set(code, room);
            conn.roomCode = code;
            conn.side = 'p1';
            conn.ready = false;
            broadcastRoomState(room);
            break;
          }

          case 'join_room': {
            const room = rooms.get(msg.roomCode.trim().toUpperCase());
            if (!room) {
              sendMsg(ws, { type: 'error', message: 'Room not found' });
              return;
            }
            leaveCurrentRoom(conn);
            conn.name = msg.playerName;
            conn.roomCode = room.code;
            conn.ready = false;
            if (!room.p1) {
              room.p1 = conn;
              conn.side = 'p1';
            } else if (!room.p2) {
              room.p2 = conn;
              conn.side = 'p2';
            } else {
              room.spectators.push(conn);
              conn.side = 'spectator';
            }
            broadcastRoomState(room);
            break;
          }

          case 'quick_match': {
            leaveCurrentRoom(conn);
            conn.name = msg.playerName;
            const waiting = quickQueue.shift();
            if (waiting && waiting !== conn && waiting.ws.readyState === WebSocket.OPEN) {
              let code = makeRoomCode();
              while (rooms.has(code)) code = makeRoomCode();
              const room: RoomState = {
                code,
                stageIdx: 0,
                ruleset: 'classic',
                p1: waiting,
                p2: conn,
                spectators: [],
              };
              rooms.set(code, room);
              waiting.roomCode = code;
              waiting.side = 'p1';
              waiting.ready = false;
              conn.roomCode = code;
              conn.side = 'p2';
              conn.ready = false;
              broadcastRoomState(room);
            } else {
              quickQueue.push(conn);
              sendMsg(ws, { type: 'searching' });
            }
            break;
          }

          case 'leave_room':
            leaveCurrentRoom(conn);
            break;

          case 'select_loadout': {
            if (!conn.roomCode) return;
            const room = rooms.get(conn.roomCode);
            if (!room) return;
            conn.charId = msg.charId;
            conn.palette = msg.palette;
            if (conn.side === 'p1') {
              if (msg.stageIdx !== undefined) room.stageIdx = msg.stageIdx;
              if (msg.ruleset !== undefined) room.ruleset = msg.ruleset;
            }
            broadcastRoomState(room);
            break;
          }

          case 'ready': {
            if (!conn.roomCode) return;
            const room = rooms.get(conn.roomCode);
            if (!room || conn.side === 'spectator') return;
            conn.ready = msg.ready;
            broadcastRoomState(room);
            maybeStartMatch(room);
            break;
          }

          case 'rematch': {
            if (!conn.roomCode) return;
            const room = rooms.get(conn.roomCode);
            if (!room || conn.side === 'spectator') return;
            conn.ready = true;
            broadcastRoomState(room);
            maybeStartMatch(room);
            break;
          }

          case 'rtc_signal': {
            if (!conn.roomCode || (conn.side !== 'p1' && conn.side !== 'p2')) return;
            const room = rooms.get(conn.roomCode);
            if (!room) return;
            const peer = conn.side === 'p1' ? room.p2 : room.p1;
            if (peer) {
              sendMsg(peer.ws, {
                type: 'rtc_signal',
                fromSide: conn.side,
                payload: msg.payload,
              });
            }
            break;
          }

          case 'relay_packet': {
            if (!conn.roomCode || (conn.side !== 'p1' && conn.side !== 'p2')) return;
            const room = rooms.get(conn.roomCode);
            if (!room) return;
            const peer = conn.side === 'p1' ? room.p2 : room.p1;
            if (peer) {
              sendMsg(peer.ws, { type: 'relay_packet', dataB64: msg.dataB64 });
            }
            break;
          }
        }
      });

      ws.on('close', () => {
        leaveCurrentRoom(conn);
        conns.delete(ws);
      });
    });

    wss.on('listening', () => {
      const addr = wss.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({
        port: boundPort,
        close: () =>
          new Promise<void>((res) => {
            for (const client of wss.clients) {
              client.terminate();
            }
            wss.close(() => res());
          }),
      });
    });
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  void startAmigosServer().then((srv) => {
    console.log(`AMIGOS Online Lobby & Rollback Signaling listening on ws://127.0.0.1:${srv.port}`);
  });
}
