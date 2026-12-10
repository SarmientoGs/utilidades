/** Utilidades de apoyo para la pantalla Bcrypt (el cifrado lo hace bcryptjs). */

export const MIN_COST = 4;
export const MAX_COST = 15;
export const DEFAULT_COST = 10;
/** bcrypt solo usa los primeros 72 bytes de la contraseña */
export const MAX_BYTES = 72;

const HASH_RE = /^\$2[aby]?\$\d{2}\$[./A-Za-z0-9]{53}$/;

export function utf8Length(text: string): number {
  return new TextEncoder().encode(text || '').length;
}

/** ¿Tiene formato de hash bcrypt ($2a$, $2b$, $2y$ o $2$)? */
export function isBcryptHash(value: string): boolean {
  const v = (value || '').trim();
  if (!HASH_RE.test(v)) return false;
  const cost = hashCost(v);
  return cost >= 4 && cost <= 31;
}

/** Versión del hash, por ejemplo "2b". */
export function hashVersion(hash: string): string {
  return hash.split('$')[1] ?? '';
}

/** Factor de costo del hash. */
export function hashCost(hash: string): number {
  return Number(hash.split('$')[2]);
}

export interface HashParts {
  ver: string;
  cost: string;
  salt: string;
  body: string;
}

/** Divide el hash en versión, costo, sal (22) y hash (31) para colorearlo. */
export function splitHash(hash: string): HashParts {
  const i = hash.indexOf('$', 1);
  const j = hash.indexOf('$', i + 1);
  return {
    ver: hash.slice(0, i + 1),
    cost: hash.slice(i + 1, j + 1),
    salt: hash.slice(j + 1, j + 23),
    body: hash.slice(j + 23),
  };
}

/** Nivel de fortaleza de 0 (vacía) a 4 (fuerte). */
export function passwordStrength(pw: string): 0 | 1 | 2 | 3 | 4 {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return Math.max(1, Math.min(4, Math.ceil((score * 4) / 5))) as 1 | 2 | 3 | 4;
}

export const STRENGTH = [
  { label: 'Sin contraseña', color: '#46464F' },
  { label: 'Débil', color: '#BA1A1A' },
  { label: 'Aceptable', color: '#9A5B00' },
  { label: 'Buena', color: '#4355B9' },
  { label: 'Fuerte', color: '#1B7A4A' },
];

/** Duración legible: 85 ms, 1,2 s */
export function formatMs(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
}

/**
 * Tiempo estimado para un costo, tomando como referencia una medición previa
 * (cada punto de costo duplica el trabajo).
 */
export function estimateMs(cost: number, refMs: number, refCost: number): number {
  return Math.max(1, Math.round(refMs * Math.pow(2, cost - refCost)));
}
