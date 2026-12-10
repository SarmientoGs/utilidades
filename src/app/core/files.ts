/** Utilidades para convertir archivos ↔ Base64 en el navegador. */

export type FormatId = 'pdf' | 'docx' | 'xlsx' | 'csv' | 'png' | 'jpg' | 'txt';
export type DetectedKind = FormatId | 'gif' | 'zip' | 'bin';

export interface FileFormat {
  id: FormatId;
  ext: string;
  tag: string;
  label: string;
  desc: string;
  mime: string;
  color: string;
}

export const FORMATS: FileFormat[] = [
  { id: 'pdf', ext: 'pdf', tag: 'PDF', label: 'PDF', desc: 'Documento', mime: 'application/pdf', color: '#C62828' },
  {
    id: 'docx',
    ext: 'docx',
    tag: 'DOCX',
    label: 'Word',
    desc: 'Documento',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    color: '#1E5BB8',
  },
  {
    id: 'xlsx',
    ext: 'xlsx',
    tag: 'XLSX',
    label: 'Excel',
    desc: 'Hoja de cálculo',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    color: '#1D7044',
  },
  { id: 'csv', ext: 'csv', tag: 'CSV', label: 'CSV', desc: 'Datos tabulares', mime: 'text/csv', color: '#2E7D6B' },
  { id: 'png', ext: 'png', tag: 'PNG', label: 'PNG', desc: 'Imagen', mime: 'image/png', color: '#7A4FB5' },
  { id: 'jpg', ext: 'jpg', tag: 'JPG', label: 'JPG', desc: 'Imagen', mime: 'image/jpeg', color: '#A65A00' },
  { id: 'txt', ext: 'txt', tag: 'TXT', label: 'Texto', desc: 'Texto plano', mime: 'text/plain', color: '#5B5B66' },
];

/** Colores de la etiqueta del archivo según su extensión. */
export const EXT_COLORS: Record<string, string> = {
  pdf: '#C62828',
  doc: '#1E5BB8',
  docx: '#1E5BB8',
  xls: '#1D7044',
  xlsx: '#1D7044',
  csv: '#2E7D6B',
  png: '#7A4FB5',
  gif: '#7A4FB5',
  webp: '#7A4FB5',
  jpg: '#A65A00',
  jpeg: '#A65A00',
  txt: '#5B5B66',
};

export const DETECTED_LABELS: Record<DetectedKind, string> = {
  pdf: 'PDF',
  docx: 'Word',
  xlsx: 'Excel',
  png: 'PNG',
  jpg: 'JPG',
  gif: 'GIF',
  zip: 'DOCX / XLSX',
  csv: 'CSV',
  txt: 'Texto',
  bin: 'binario desconocido',
};

export interface ParsedBase64 {
  /** Base64 estándar normalizado y con relleno */
  clean: string;
  valid: boolean;
  /** MIME del prefijo Data URI, si lo había */
  mime: string;
  /** Tamaño en bytes del contenido decodificado */
  size: number;
  empty: boolean;
}

/** Tamaño legible: 512 B, 1,5 KB, 2,34 MB */
export function humanSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(n / 1048576).toFixed(2).replace('.', ',')} MB`;
}

/** Acepta Base64 puro, URL-safe o un Data URI; ignora espacios y saltos de línea. */
export function parseBase64(raw: string): ParsedBase64 {
  let s = (raw || '').trim();
  let mime = '';
  const m = s.match(/^data:([^;,]*)[^,]*,/);
  if (m) {
    mime = m[1];
    s = s.slice(m[0].length);
  }
  let clean = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const r = clean.length % 4;
  if (r === 2) clean += '==';
  else if (r === 3) clean += '=';
  const valid = clean.length > 0 && clean.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(clean);
  const size = valid ? (clean.length / 4) * 3 - (clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0) : 0;
  return { clean, valid, mime, size, empty: !s };
}

/** Decodifica Base64 a bytes. Si se indica `maxChars`, solo decodifica el inicio. */
export function base64ToBytes(clean: string, maxChars = Infinity): Uint8Array {
  const part = clean.slice(0, Math.floor(Math.min(maxChars, clean.length) / 4) * 4);
  try {
    const bin = atob(part);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return new Uint8Array(0);
  }
}

/** Detecta el tipo de contenido por el MIME del Data URI o por sus primeros bytes. */
export function detectKind(p: ParsedBase64): DetectedKind | null {
  if (!p.valid) return null;
  const mimeMap: Record<string, FormatId> = {
    'application/pdf': 'pdf',
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'text/csv': 'csv',
    'text/plain': 'txt',
  };
  if (p.mime && mimeMap[p.mime]) return mimeMap[p.mime];
  if (p.mime.includes('wordprocessingml')) return 'docx';
  if (p.mime.includes('spreadsheetml')) return 'xlsx';

  const b = base64ToBytes(p.clean, 2400);
  if (b.length >= 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf';
  if (b.length >= 4 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length >= 3 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'gif';
  if (b.length >= 2 && b[0] === 0x50 && b[1] === 0x4b) return 'zip';

  let isText = b.length > 0;
  for (const c of b) {
    if (c < 9 || (c > 13 && c < 32)) {
      isText = false;
      break;
    }
  }
  if (!isText) return 'bin';
  const lines = new TextDecoder('utf-8')
    .decode(b)
    .split('\n')
    .filter((l) => l.trim());
  if (lines.length >= 2 && /[,;]/.test(lines[0]) && /[,;]/.test(lines[1])) return 'csv';
  return 'txt';
}

/** ¿El contenido detectado es compatible con el formato elegido? */
export function isCompatible(detected: DetectedKind | null, fmt: FormatId): boolean {
  if (!detected || detected === 'bin' || detected === fmt) return true;
  if (detected === 'zip') return fmt === 'docx' || fmt === 'xlsx';
  if (detected === 'txt' || detected === 'csv') return fmt === 'txt' || fmt === 'csv';
  return false;
}

/** Descarga un Blob con el nombre indicado. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
