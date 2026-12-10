import { normalizeHex, shadowCode, shadowCss, toRgba } from './shadow';

describe('shadow', () => {
  const sh = { x: 0, y: 4, blur: 16, spread: 0, color: '#1b1b21', opacity: 14, inset: false };

  it('genera el valor de box-shadow', () => {
    expect(toRgba('#1b1b21', 14)).toBe('rgba(27, 27, 33, 0.14)');
    expect(shadowCss(sh)).toBe('0 4px 16px 0 rgba(27, 27, 33, 0.14)');
    expect(shadowCss({ ...sh, inset: true })).toBe('inset 0 4px 16px 0 rgba(27, 27, 33, 0.14)');
  });

  it('genera código CSS, Tailwind y SCSS', () => {
    expect(shadowCode('css', sh, 24)).toContain('box-shadow: 0 4px 16px 0 rgba(27, 27, 33, 0.14);');
    expect(shadowCode('tw', sh, 24)).toContain('rounded-[24px] shadow-[0_4px_16px_0_rgba(27,27,33,0.14)]');
    expect(shadowCode('scss', sh, 24)).toContain('$sombra-tarjeta: 0 4px 16px 0 rgba(27, 27, 33, 0.14);');
  });

  it('normaliza colores hexadecimales', () => {
    expect(normalizeHex('#0f0')).toBe('#00ff00');
    expect(normalizeHex('AABBCC')).toBe('#aabbcc');
    expect(normalizeHex('#12')).toBeNull();
  });
});
