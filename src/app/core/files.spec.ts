import { detectKind, humanSize, isCompatible, parseBase64 } from './files';

describe('files', () => {
  it('parsea Base64 puro, URL-safe y Data URI', () => {
    expect(parseBase64('SG9sYQ').valid).toBe(true);
    expect(parseBase64('SG9sYQ').size).toBe(4);
    const uri = parseBase64('data:text/plain;base64,SG9sYQ==');
    expect(uri.mime).toBe('text/plain');
    expect(uri.clean).toBe('SG9sYQ==');
    expect(parseBase64('@@@').valid).toBe(false);
    expect(parseBase64('').empty).toBe(true);
  });

  it('detecta el tipo por la firma de bytes', () => {
    expect(detectKind(parseBase64('iVBORw0KGgo='))).toBe('png');
    expect(detectKind(parseBase64('JVBERi0xLjQ='))).toBe('pdf');
    expect(detectKind(parseBase64('/9j/4AAQ'))).toBe('jpg');
    expect(detectKind(parseBase64('UEsDBBQ='))).toBe('zip');
    expect(detectKind(parseBase64(btoa('a,b\nc,d')))).toBe('csv');
    expect(detectKind(parseBase64(btoa('hola')))).toBe('txt');
    expect(detectKind(parseBase64('@@@'))).toBeNull();
  });

  it('valida compatibilidad entre lo detectado y el formato', () => {
    expect(isCompatible('png', 'png')).toBe(true);
    expect(isCompatible('png', 'pdf')).toBe(false);
    expect(isCompatible('zip', 'xlsx')).toBe(true);
    expect(isCompatible('csv', 'txt')).toBe(true);
    expect(isCompatible('bin', 'pdf')).toBe(true);
  });

  it('formatea tamaños', () => {
    expect(humanSize(512)).toBe('512 B');
    expect(humanSize(1536)).toBe('1,5 KB');
    expect(humanSize(2 * 1048576)).toBe('2,00 MB');
  });
});
