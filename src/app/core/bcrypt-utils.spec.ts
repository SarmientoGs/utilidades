import bcrypt from 'bcryptjs';
import { estimateMs, formatMs, isBcryptHash, passwordStrength, splitHash, utf8Length } from './bcrypt-utils';

describe('bcrypt-utils', () => {
  const sample = '$2b$10$CohUV/XImo.4JNbQa.5QFObCB3hWjbPYaPatGb6suUPErUUIR7jwG';

  it('valida el formato de un hash bcrypt', () => {
    expect(isBcryptHash(sample)).toBe(true);
    expect(isBcryptHash('$2y$12$' + 'a'.repeat(53))).toBe(true);
    expect(isBcryptHash('$2b$10$abc')).toBe(false);
    expect(isBcryptHash('$2x$10$' + 'a'.repeat(53))).toBe(false);
  });

  it('divide el hash en sus partes', () => {
    const p = splitHash(sample);
    expect(p.ver).toBe('$2b$');
    expect(p.cost).toBe('10$');
    expect(p.salt.length).toBe(22);
    expect(p.body.length).toBe(31);
  });

  it('calcula fortaleza, bytes y tiempos', () => {
    expect(passwordStrength('')).toBe(0);
    expect(passwordStrength('abc')).toBe(1);
    expect(passwordStrength('MiClave#2026')).toBe(4);
    expect(utf8Length('ñ')).toBe(2);
    expect(estimateMs(12, 100, 10)).toBe(400);
    expect(formatMs(1500)).toBe('1,5 s');
  });

  it('cifra y verifica con bcryptjs', async () => {
    const hash = await bcrypt.hash('secreto', 4);
    expect(isBcryptHash(hash)).toBe(true);
    expect(await bcrypt.compare('secreto', hash)).toBe(true);
    expect(await bcrypt.compare('otro', hash)).toBe(false);
  });
});
