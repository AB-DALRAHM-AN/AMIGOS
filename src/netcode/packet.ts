export const PacketType = {
  INPUT: 1,
  PING: 2,
  PONG: 3,
  HASH: 4,
} as const;

export type DecodedPacket =
  | { readonly type: typeof PacketType.INPUT; readonly startFrame: number; readonly inputs: readonly number[] }
  | { readonly type: typeof PacketType.PING; readonly seq: number; readonly sentAtMs: number }
  | { readonly type: typeof PacketType.PONG; readonly seq: number; readonly sentAtMs: number }
  | { readonly type: typeof PacketType.HASH; readonly frame: number; readonly hash: number };

export function encodeInputPacket(startFrame: number, inputs: readonly number[]): Uint8Array {
  const count = Math.min(12, inputs.length);
  const buf = new ArrayBuffer(6 + count * 4);
  const view = new DataView(buf);
  view.setUint8(0, PacketType.INPUT);
  view.setUint8(1, count);
  view.setUint32(2, startFrame >>> 0, true);
  for (let i = 0; i < count; i++) {
    view.setUint32(6 + i * 4, inputs[i] >>> 0, true);
  }
  return new Uint8Array(buf);
}

export function encodePingPacket(type: typeof PacketType.PING | typeof PacketType.PONG, seq: number, sentAtMs: number): Uint8Array {
  const buf = new ArrayBuffer(13);
  const view = new DataView(buf);
  view.setUint8(0, type);
  view.setUint32(1, seq >>> 0, true);
  view.setFloat64(5, sentAtMs, true);
  return new Uint8Array(buf);
}

export function encodeHashPacket(frame: number, hash: number): Uint8Array {
  const buf = new ArrayBuffer(9);
  const view = new DataView(buf);
  view.setUint8(0, PacketType.HASH);
  view.setUint32(1, frame >>> 0, true);
  view.setUint32(5, hash >>> 0, true);
  return new Uint8Array(buf);
}

export function decodePacket(data: Uint8Array): DecodedPacket | null {
  if (data.byteLength < 1) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const type = view.getUint8(0);

  if (type === PacketType.INPUT) {
    if (data.byteLength < 6) return null;
    const count = view.getUint8(1);
    if (count > 12 || data.byteLength < 6 + count * 4) return null;
    const startFrame = view.getUint32(2, true);
    const inputs: number[] = [];
    for (let i = 0; i < count; i++) {
      inputs.push(view.getUint32(6 + i * 4, true));
    }
    return { type: PacketType.INPUT, startFrame, inputs };
  }

  if (type === PacketType.PING || type === PacketType.PONG) {
    if (data.byteLength < 13) return null;
    return {
      type,
      seq: view.getUint32(1, true),
      sentAtMs: view.getFloat64(5, true),
    };
  }

  if (type === PacketType.HASH) {
    if (data.byteLength < 9) return null;
    return {
      type: PacketType.HASH,
      frame: view.getUint32(1, true),
      hash: view.getUint32(5, true),
    };
  }

  return null;
}

export function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}
