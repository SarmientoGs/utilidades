import { Base64Error, decodeBase64, encodeBase64 } from './base64';

describe('base64', () => {
  const plain = { urlSafe: false, mime: false };

  it('codifica y decodifica UTF-8', () => {
    expect(encodeBase64('Hola ñ á', plain)).toBe('SG9sYSDDsSDDoQ==');
    expect(decodeBase64('SG9sYSDDsSDDoQ==')).toBe('Hola ñ á');
  });

  it('soporta URL-safe y MIME', () => {
    expect(encodeBase64('¿?>>>', { urlSafe: true, mime: false })).toBe('wr8_Pj4-');
    expect(decodeBase64('wr8_Pj4-')).toBe('¿?>>>');
    const long = encodeBase64('a'.repeat(100), { urlSafe: false, mime: true });
    expect(long.split('\n')[0].length).toBe(76);
  });

  it('detecta Base64 inválido y binario', () => {
    expect(() => decodeBase64('@@@')).toThrowError(Base64Error);
    try {
      decodeBase64('/w==');
    } catch (e) {
      expect((e as Base64Error).kind).toBe('binary');
    }
  });
});
