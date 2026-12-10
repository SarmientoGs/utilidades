/** Utilidades para decodificar, firmar y verificar JWT con la Web Crypto API. */

export type SigState =
  | 'ok'
  | 'bad'
  | 'nokey'
  | 'keyerr'
  | 'none'
  | 'unsupported'
  | 'na'
  | 'pending';

export type AlgFamily = 'hmac' | 'rsa' | 'pss' | 'ecdsa' | 'none' | 'other';

const enc = new TextEncoder();

// ---------- Base64URL ----------
export function b64urlToBytes(value: string): Uint8Array {
  let s = value.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function bytesToB64url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function strToB64url(text: string): string {
  return bytesToB64url(enc.encode(text));
}

// ---------- Decodificación ----------
export interface DecodedJwt {
  error: string;
  headerText: string;
  payloadText: string;
}

/** Decodifica un token y devuelve su encabezado y carga útil formateados. */
export function decodeJwt(token: string): DecodedJwt {
  const t = (token || '').trim();
  if (!t) return { error: '', headerText: '', payloadText: '' };
  const parts = t.split('.');
  if (parts.length !== 3) {
    return {
      error: 'Un JWT tiene tres partes separadas por puntos: encabezado.carga.firma',
      headerText: '',
      payloadText: '',
    };
  }
  try {
    const dec = new TextDecoder('utf-8', { fatal: true });
    const h = JSON.parse(dec.decode(b64urlToBytes(parts[0])));
    const p = JSON.parse(dec.decode(b64urlToBytes(parts[1])));
    return { error: '', headerText: JSON.stringify(h, null, 2), payloadText: JSON.stringify(p, null, 2) };
  } catch {
    return {
      error: 'No se pudo decodificar: revisa que el token esté completo y sin espacios.',
      headerText: '',
      payloadText: '',
    };
  }
}

/** Divide el token en sus partes para colorearlo. */
export function splitToken(token: string): { p0: string; d1: string; p1: string; d2: string; p2: string } {
  const i1 = token.indexOf('.');
  if (i1 < 0) return { p0: token, d1: '', p1: '', d2: '', p2: '' };
  const i2 = token.indexOf('.', i1 + 1);
  if (i2 < 0) return { p0: token.slice(0, i1), d1: '.', p1: token.slice(i1 + 1), d2: '', p2: '' };
  return {
    p0: token.slice(0, i1),
    d1: '.',
    p1: token.slice(i1 + 1, i2),
    d2: '.',
    p2: token.slice(i2 + 1),
  };
}

export function algOf(headerText: string): string {
  try {
    const alg = JSON.parse(headerText)?.alg;
    return typeof alg === 'string' && alg ? alg : '—';
  } catch {
    return '—';
  }
}

export function algFamily(alg: string): AlgFamily {
  if (/^HS(256|384|512)$/.test(alg)) return 'hmac';
  if (/^RS(256|384|512)$/.test(alg)) return 'rsa';
  if (/^PS(256|384|512)$/.test(alg)) return 'pss';
  if (/^ES(256|384|512)$/.test(alg)) return 'ecdsa';
  if (alg === 'none') return 'none';
  return 'other';
}

function shaOf(alg: string): string {
  return `SHA-${alg.slice(2)}`;
}

// ---------- Claves ----------
/** Bytes de la clave secreta (texto UTF-8 o Base64/Base64URL). Null si el Base64 no es válido. */
export function secretBytes(secret: string, isBase64: boolean): Uint8Array | null {
  if (!isBase64) return enc.encode(secret);
  const s = secret.trim();
  if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(s)) return null;
  try {
    return b64urlToBytes(s.replace(/=+$/, ''));
  } catch {
    return null;
  }
}

function pemToDer(pem: string): ArrayBuffer {
  const b64 = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function hmacKey(alg: string, secret: Uint8Array, usage: KeyUsage): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', secret as BufferSource, { name: 'HMAC', hash: shaOf(alg) }, false, [usage]);
}

/** Firma `data` con HMAC y devuelve la firma en Base64URL. */
export async function hmacSign(alg: string, secret: Uint8Array, data: string): Promise<string> {
  const key = await hmacKey(alg, secret, 'sign');
  return bytesToB64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data))));
}

const EC_CURVES: Record<string, string> = { ES256: 'P-256', ES384: 'P-384', ES512: 'P-521' };

// ---------- Verificación ----------
export interface VerifyInput {
  token: string;
  headerText: string;
  secret: string;
  secretIsBase64: boolean;
  publicKey: string;
}

/** Verifica la firma del token con la clave adecuada según su algoritmo. */
export async function verifyJwt(input: VerifyInput): Promise<SigState> {
  const parts = input.token.trim().split('.');
  if (parts.length !== 3 || !input.headerText) return 'na';
  const alg = algOf(input.headerText);
  const family = algFamily(alg);
  const data = enc.encode(`${parts[0]}.${parts[1]}`);

  try {
    switch (family) {
      case 'hmac': {
        if (!input.secret) return 'nokey';
        const secret = secretBytes(input.secret, input.secretIsBase64);
        if (!secret) return 'keyerr';
        return (await hmacSign(alg, secret, `${parts[0]}.${parts[1]}`)) === parts[2] ? 'ok' : 'bad';
      }
      case 'rsa':
      case 'pss':
      case 'ecdsa': {
        if (!input.publicKey.trim()) return 'nokey';
        const hash = shaOf(alg);
        let importAlg: RsaHashedImportParams | EcKeyImportParams;
        let verifyAlg: AlgorithmIdentifier | RsaPssParams | EcdsaParams;
        if (family === 'rsa') {
          importAlg = { name: 'RSASSA-PKCS1-v1_5', hash };
          verifyAlg = { name: 'RSASSA-PKCS1-v1_5' };
        } else if (family === 'pss') {
          importAlg = { name: 'RSA-PSS', hash };
          verifyAlg = { name: 'RSA-PSS', saltLength: Number(alg.slice(2)) / 8 };
        } else {
          importAlg = { name: 'ECDSA', namedCurve: EC_CURVES[alg] };
          verifyAlg = { name: 'ECDSA', hash };
        }
        let key: CryptoKey;
        try {
          key = await crypto.subtle.importKey('spki', pemToDer(input.publicKey), importAlg, false, ['verify']);
        } catch {
          return 'keyerr';
        }
        const ok = await crypto.subtle.verify(verifyAlg, key, b64urlToBytes(parts[2]) as BufferSource, data);
        return ok ? 'ok' : 'bad';
      }
      case 'none':
        return 'none';
      default:
        return 'unsupported';
    }
  } catch {
    return 'keyerr';
  }
}

// ---------- Claims ----------
export const CLAIM_LABELS: Record<string, string> = {
  iss: 'Emisor',
  sub: 'Sujeto',
  aud: 'Audiencia',
  exp: 'Expira',
  nbf: 'Válido desde',
  iat: 'Emitido',
  jti: 'ID del token',
};

const TIME_CLAIMS = ['exp', 'nbf', 'iat'];

export interface ClaimRow {
  key: string;
  label: string;
  value: string;
  sub: string;
}

export interface TimeInfo {
  date: string;
  rel: string;
  diff: number;
}

/** Fecha legible y tiempo relativo de un timestamp en segundos. */
export function describeTime(seconds: number, nowMs: number): TimeInfo {
  const date = new Date(seconds * 1000).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
  const diff = seconds - nowMs / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  let rel: string;
  if (abs < 3600) rel = rtf.format(Math.round(diff / 60), 'minute');
  else if (abs < 86400 * 2) rel = rtf.format(Math.round(diff / 3600), 'hour');
  else rel = rtf.format(Math.round(diff / 86400), 'day');
  return { date, rel, diff };
}

/** Filas de la tabla de claims: primero los registrados, luego los personalizados. */
export function claimRows(payload: unknown, nowMs: number): ClaimRow[] {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return [];
  const obj = payload as Record<string, unknown>;
  const keys = Object.keys(obj);
  const ordered = [
    ...Object.keys(CLAIM_LABELS).filter((k) => keys.includes(k)),
    ...keys.filter((k) => !CLAIM_LABELS[k]),
  ];
  return ordered.map((k) => {
    const v = obj[k];
    const t = TIME_CLAIMS.includes(k) && typeof v === 'number' ? describeTime(v, nowMs) : null;
    return {
      key: k,
      label: CLAIM_LABELS[k] ?? 'Personalizado',
      value: t ? t.date : typeof v === 'string' ? v : JSON.stringify(v),
      sub: t ? `${t.rel} · ${v}` : '',
    };
  });
}

/** Fórmula de la firma que se muestra en la sección FIRMA. */
export function signatureFormula(alg: string): string {
  const family = algFamily(alg);
  const bits = alg.slice(2);
  const fn =
    family === 'hmac'
      ? `HMACSHA${bits}`
      : family === 'rsa'
        ? `RSASHA${bits}`
        : family === 'pss'
          ? `RSAPSSSHA${bits}`
          : family === 'ecdsa'
            ? `ECDSASHA${bits}`
            : 'FIRMA';
  const key = family === 'hmac' || family === 'other' || family === 'none' ? 'claveSecreta' : 'clavePublica';
  return `${fn}(\n  base64UrlEncode(encabezado) + "." +\n  base64UrlEncode(cargaUtil),\n  ${key}\n)`;
}
