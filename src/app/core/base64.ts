export type Base64ErrorKind = 'invalid' | 'binary';

export class Base64Error extends Error {
  constructor(readonly kind: Base64ErrorKind) {
    super(kind);
  }
}

export interface EncodeOptions {
  /** Usa - y _ en lugar de + y / (y omite el relleno =) */
  urlSafe: boolean;
  /** Corta la salida cada 76 caracteres */
  mime: boolean;
}

/** Codifica texto UTF-8 a Base64. */
export function encodeBase64(text: string, opts: EncodeOptions): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  let out = btoa(bin);
  if (opts.urlSafe) out = out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  if (opts.mime) out = out.replace(/(.{76})/g, '$1\n').trim();
  return out;
}

/** Decodifica Base64 (estándar o URL-safe, con o sin saltos de línea) a texto UTF-8. */
export function decodeBase64(value: string): string {
  let t = value.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (/[^A-Za-z0-9+/=]/.test(t) || t.length % 4 === 1) throw new Base64Error('invalid');
  while (t.length % 4) t += '=';
  let bin: string;
  try {
    bin = atob(t);
  } catch {
    throw new Base64Error('invalid');
  }
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Base64Error('binary');
  }
}

/** Número de bytes UTF-8 de un texto. */
export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}
