import {
  algFamily,
  algOf,
  b64urlToBytes,
  bytesToB64url,
  claimRows,
  decodeJwt,
  secretBytes,
  signatureFormula,
  splitToken,
  verifyJwt,
} from './jwt';

// Token de referencia de jwt.io, firmado con "your-256-bit-secret"
const IO =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';

describe('jwt', () => {
  it('codifica y decodifica Base64URL', () => {
    const bytes = new Uint8Array([251, 255, 0, 62, 63]);
    const s = bytesToB64url(bytes);
    expect(s).not.toMatch(/[+/=]/);
    expect(Array.from(b64urlToBytes(s))).toEqual(Array.from(bytes));
  });

  it('decodifica un token válido', () => {
    const d = decodeJwt(IO);
    expect(d.error).toBe('');
    expect(JSON.parse(d.headerText)).toEqual({ alg: 'HS256', typ: 'JWT' });
    expect(JSON.parse(d.payloadText).name).toBe('John Doe');
    expect(algOf(d.headerText)).toBe('HS256');
  });

  it('informa tokens mal formados', () => {
    expect(decodeJwt('').error).toBe('');
    expect(decodeJwt('abc.def').error).toContain('tres partes');
    expect(decodeJwt('a.b.c').error).toContain('No se pudo decodificar');
  });

  it('divide el token para colorearlo', () => {
    expect(splitToken('aa.bb.cc')).toEqual({ p0: 'aa', d1: '.', p1: 'bb', d2: '.', p2: 'cc' });
    expect(splitToken('aa')).toEqual({ p0: 'aa', d1: '', p1: '', d2: '', p2: '' });
  });

  it('clasifica algoritmos y arma la fórmula', () => {
    expect(algFamily('HS512')).toBe('hmac');
    expect(algFamily('PS384')).toBe('pss');
    expect(algFamily('none')).toBe('none');
    expect(algOf('no json')).toBe('—');
    expect(signatureFormula('RS256')).toContain('RSASHA256(');
    expect(signatureFormula('RS256')).toContain('clavePublica');
  });

  it('valida claves en Base64', () => {
    expect(secretBytes('abc', false)?.length).toBe(3);
    expect(secretBytes('YWJj', true)?.length).toBe(3);
    expect(secretBytes('no válida!', true)).toBeNull();
  });

  it('verifica firmas HMAC', async () => {
    const base = { token: IO, headerText: decodeJwt(IO).headerText, secretIsBase64: false, publicKey: '' };
    expect(await verifyJwt({ ...base, secret: 'your-256-bit-secret' })).toBe('ok');
    expect(await verifyJwt({ ...base, secret: 'otra' })).toBe('bad');
    expect(await verifyJwt({ ...base, secret: '' })).toBe('nokey');
    expect(await verifyJwt({ ...base, token: 'x', secret: 'a' })).toBe('na');
  });

  it('ordena los claims con los registrados primero', () => {
    const rows = claimRows({ name: 'Ana', exp: 2000000000, sub: '1' }, 0);
    expect(rows.map((r) => r.key)).toEqual(['sub', 'exp', 'name']);
    expect(rows[1].label).toBe('Expira');
    expect(rows[1].sub).toContain('2000000000');
    expect(rows[2].label).toBe('Personalizado');
    expect(claimRows([1, 2], 0)).toEqual([]);
  });
});
