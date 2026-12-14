import { filterTools, TOOLS } from './inicio';

describe('Inicio: filtro de herramientas', () => {
  const ids = (q: string, cat: Parameters<typeof filterTools>[2]) => filterTools(TOOLS, q, cat).map((t) => t.id);

  it('muestra todas sin filtros y cada una apunta a su pantalla', () => {
    expect(ids('', 'all')).toEqual(['texto', 'archivo', 'sombras', 'jira', 'bcrypt', 'jwt']);
    expect(TOOLS.map((t) => t.path)).toEqual(['/texto', '/archivo', '/sombras', '/jira', '/bcrypt', '/jwt']);
  });

  it('filtra por categoría', () => {
    expect(ids('', 'seg')).toEqual(['bcrypt', 'jwt']);
    expect(ids('', 'cod')).toEqual(['texto', 'archivo']);
  });

  it('busca sin distinguir mayúsculas ni acentos', () => {
    expect(ids('CONTRASENA', 'all')).toEqual(['bcrypt']);
    expect(ids('pdf', 'all')).toEqual(['archivo']);
    expect(ids('css', 'seg')).toEqual([]);
  });
});
