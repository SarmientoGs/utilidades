/** Lógica del generador de box-shadow. */

export interface Shadow {
  x: number;
  y: number;
  blur: number;
  spread: number;
  /** Color en hexadecimal (#RRGGBB) */
  color: string;
  /** Opacidad 0–100 */
  opacity: number;
  inset: boolean;
}

export type StageBg = 'light' | 'gray' | 'dark';
export type CodeTab = 'css' | 'tw' | 'scss';

export interface Preset {
  id: string;
  label: string;
  shadow: Shadow;
  bg?: StageBg;
  box?: string;
}

const s = (x: number, y: number, blur: number, spread: number, color: string, opacity: number, inset = false): Shadow => ({
  x,
  y,
  blur,
  spread,
  color,
  opacity,
  inset,
});

export const PRESETS: Preset[] = [
  { id: 'suave', label: 'Suave', shadow: s(0, 4, 16, 0, '#1b1b21', 14) },
  { id: 'elevado', label: 'Elevado', shadow: s(0, 12, 32, -8, '#1b1b21', 25) },
  { id: 'flotante', label: 'Flotante', shadow: s(0, 32, 64, -16, '#2a2f6b', 35) },
  { id: 'neu', label: 'Neumórfico', bg: 'gray', box: '#e6e7ee', shadow: s(12, 12, 24, 0, '#a3a6b8', 60) },
  { id: 'interior', label: 'Interior', shadow: s(0, 2, 8, 0, '#1b1b21', 25, true) },
  { id: 'nitido', label: 'Borde nítido', shadow: s(8, 8, 0, 0, '#4355b9', 100) },
  { id: 'brillo', label: 'Resplandor', bg: 'dark', box: '#2b2d52', shadow: s(0, 0, 40, 4, '#7c8cff', 60) },
];

export const STAGE_BGS: { id: StageBg; label: string; color: string }[] = [
  { id: 'light', label: 'Claro', color: '#F5F2FA' },
  { id: 'gray', label: 'Gris', color: '#E6E7EE' },
  { id: 'dark', label: 'Oscuro', color: '#1B1B21' },
];

export const CODE_TABS: { id: CodeTab; label: string }[] = [
  { id: 'css', label: 'CSS' },
  { id: 'tw', label: 'Tailwind' },
  { id: 'scss', label: 'SCSS' },
];

export interface SliderDef {
  key: 'x' | 'y' | 'blur' | 'spread' | 'opacity';
  label: string;
  min: number;
  max: number;
  unit: string;
}

export const SHADOW_SLIDERS: SliderDef[] = [
  { key: 'x', label: 'Desplazamiento X', min: -100, max: 100, unit: 'px' },
  { key: 'y', label: 'Desplazamiento Y', min: -100, max: 100, unit: 'px' },
  { key: 'blur', label: 'Desenfoque', min: 0, max: 150, unit: 'px' },
  { key: 'spread', label: 'Propagación', min: -60, max: 60, unit: 'px' },
  { key: 'opacity', label: 'Opacidad', min: 0, max: 100, unit: '%' },
];

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** Convierte #RRGGBB + opacidad (0–100) a rgba(). */
export function toRgba(hex: string, opacity: number, compact = false): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const a = (opacity / 100).toFixed(2);
  return compact ? `rgba(${r},${g},${b},${a})` : `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** Valor de la propiedad box-shadow. */
export function shadowCss(sh: Shadow, compact = false): string {
  const px = (v: number) => (v === 0 ? '0' : `${v}px`);
  return `${sh.inset ? 'inset ' : ''}${px(sh.x)} ${px(sh.y)} ${px(sh.blur)} ${px(sh.spread)} ${toRgba(sh.color, sh.opacity, compact)}`;
}

/** Código listo para copiar en el formato elegido. */
export function shadowCode(tab: CodeTab, sh: Shadow, radius: number): string {
  const value = shadowCss(sh);
  switch (tab) {
    case 'css':
      return `.tarjeta {\n  border-radius: ${radius}px;\n  box-shadow: ${value};\n}`;
    case 'tw':
      return `<div class="rounded-[${radius}px] shadow-[${shadowCss(sh, true).replace(/ /g, '_')}]">\n  …\n</div>`;
    case 'scss':
      return `$sombra-tarjeta: ${value};\n\n.tarjeta {\n  border-radius: ${radius}px;\n  box-shadow: $sombra-tarjeta;\n}`;
  }
}

/** Normaliza un color escrito a mano (#abc, abc, #aabbcc) a #rrggbb. */
export function normalizeHex(value: string): string | null {
  let v = value.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(v)) v = v.replace(/./g, (c) => c + c);
  return /^[0-9a-f]{6}$/i.test(v) ? `#${v.toLowerCase()}` : null;
}
