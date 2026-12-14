import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';

type CatId = 'all' | 'cod' | 'css' | 'prod' | 'seg';

export interface Tool {
  id: 'texto' | 'archivo' | 'sombras' | 'jira' | 'bcrypt' | 'jwt';
  path: string;
  cat: Exclude<CatId, 'all'>;
  catLabel: string;
  title: string;
  description: string;
  tags: string[];
  icon: string;
  /** Color del ícono */
  color: string;
  /** Color del texto de categoría y del enlace */
  dark: string;
  /** Fondo de la ilustración */
  tint: string;
  words: string;
}

export const TOOLS: Tool[] = [
  {
    id: 'texto',
    path: '/texto',
    cat: 'cod',
    catLabel: 'Codificación',
    title: 'Texto ↔ Base64',
    description: 'Codifica y decodifica texto UTF-8 al instante, con opción URL-safe y saltos MIME.',
    tags: ['En vivo', 'URL-safe'],
    icon: 'title',
    color: '#4355B9',
    dark: '#3445A6',
    tint: '#EEF0FF',
    words: 'texto base64 codificar decodificar utf-8 url-safe',
  },
  {
    id: 'archivo',
    path: '/archivo',
    cat: 'cod',
    catLabel: 'Codificación',
    title: 'Archivo ↔ Base64',
    description: 'Convierte archivos a Base64 y reconstrúyelos para descargarlos en el formato que elijas.',
    tags: ['PDF · DOCX · XLSX', 'Vista previa'],
    icon: 'description',
    color: '#00796B',
    dark: '#00574D',
    tint: '#E3F3F0',
    words: 'archivo base64 pdf docx excel xlsx csv imagen png jpg txt descargar',
  },
  {
    id: 'sombras',
    path: '/sombras',
    cat: 'css',
    catLabel: 'CSS',
    title: 'Generador de box-shadow',
    description: 'Combina capas de sombra, ajústalas en vivo y copia el código listo para usar.',
    tags: ['CSS · Tailwind · SCSS', '7 ajustes rápidos'],
    icon: 'filter_none',
    color: '#7B3FBF',
    dark: '#5E2A9C',
    tint: '#F3EBFB',
    words: 'box-shadow sombra sombras css tailwind scss generador',
  },
  {
    id: 'jira',
    path: '/jira',
    cat: 'prod',
    catLabel: 'Productividad',
    title: 'Registro Jira',
    description: 'Visualiza las horas y el rango de actividad de cada desarrollador en un calendario.',
    tags: ['Por desarrollador', 'Captura PNG'],
    icon: 'calendar_month',
    color: '#C4470A',
    dark: '#9C3708',
    tint: '#FDEEE6',
    words: 'jira registro calendario horas desarrollador worklog captura png',
  },
  {
    id: 'bcrypt',
    path: '/bcrypt',
    cat: 'seg',
    catLabel: 'Seguridad',
    title: 'Bcrypt',
    description: 'Cifra contraseñas con bcrypt y comprueba si una contraseña coincide con un hash.',
    tags: ['Cifrar', 'Verificar', 'Costo ajustable'],
    icon: 'lock',
    color: '#9A5B00',
    dark: '#7A4500',
    tint: '#FFF1DE',
    words: 'bcrypt hash contraseña password cifrar verificar',
  },
  {
    id: 'jwt',
    path: '/jwt',
    cat: 'seg',
    catLabel: 'Seguridad',
    title: 'Depurador JWT',
    description: 'Decodifica tokens, revisa sus claims y verifica la firma con tu clave.',
    tags: ['HS · RS · PS', 'Claims legibles'],
    icon: 'key',
    color: '#C2185B',
    dark: '#A3154F',
    tint: '#FCEAF1',
    words: 'jwt token json web claims firma clave depurador',
  },
];

const CATS: { id: CatId; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'cod', label: 'Codificación' },
  { id: 'css', label: 'CSS' },
  { id: 'prod', label: 'Productividad' },
  { id: 'seg', label: 'Seguridad' },
];

function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Herramientas que coinciden con la categoría y el texto buscado. */
export function filterTools(tools: Tool[], q: string, cat: CatId): Tool[] {
  const term = normalize(q.trim());
  return tools.filter(
    (t) => (cat === 'all' || t.cat === cat) && (!term || normalize(`${t.title} ${t.words}`).includes(term)),
  );
}

@Component({
  selector: 'app-inicio',
  imports: [RouterLink, MatIconModule],
  templateUrl: './inicio.html',
  styleUrl: './inicio.scss',
})
export class Inicio {
  readonly cats = CATS;
  readonly q = signal('');
  readonly cat = signal<CatId>('all');

  readonly tools = computed(() => filterTools(TOOLS, this.q(), this.cat()));
  readonly countText = computed(() => {
    const n = this.tools().length;
    return n === TOOLS.length ? `${n} herramientas` : `${n} de ${TOOLS.length} herramientas`;
  });

  onQ(e: Event): void {
    this.q.set((e.target as HTMLInputElement).value);
  }

  reset(): void {
    this.q.set('');
    this.cat.set('all');
  }
}
