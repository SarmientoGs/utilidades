export interface MenuItem {
  /** Texto visible debajo del icono */
  label: string;
  /** Nombre del icono de Material Icons */
  icon: string;
  /** Ruta de la pantalla */
  path: string;
}

/** Elementos del menú lateral. Agrega aquí las nuevas pantallas. */
export const MENU_ITEMS: MenuItem[] = [
  { label: 'Inicio', icon: 'home', path: '/inicio' },
  { label: 'Texto', icon: 'title', path: '/texto' },
  { label: 'Archivo', icon: 'description', path: '/archivo' },
  { label: 'Sombras', icon: 'filter_none', path: '/sombras' },
  { label: 'Jira', icon: 'calendar_month', path: '/jira' },
  { label: 'Bcrypt', icon: 'lock', path: '/bcrypt' },
  { label: 'JWT', icon: 'key', path: '/jwt' },
];
