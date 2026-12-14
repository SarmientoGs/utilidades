import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inicio' },
  {
    path: 'inicio',
    title: 'Inicio · Utilidades',
    loadComponent: () => import('./pages/inicio/inicio').then((m) => m.Inicio),
  },
  {
    path: 'texto',
    title: 'Texto ↔ Base64 · Utilidades',
    loadComponent: () => import('./pages/texto-base64/texto-base64').then((m) => m.TextoBase64),
  },
  {
    path: 'archivo',
    title: 'Archivo ↔ Base64 · Utilidades',
    loadComponent: () => import('./pages/archivo-base64/archivo-base64').then((m) => m.ArchivoBase64),
  },
  {
    path: 'sombras',
    title: 'Generador de box-shadow · Utilidades',
    loadComponent: () => import('./pages/box-shadow/box-shadow').then((m) => m.BoxShadow),
  },
  {
    path: 'bcrypt',
    title: 'Bcrypt · Utilidades',
    loadComponent: () => import('./pages/bcrypt/bcrypt').then((m) => m.Bcrypt),
  },
  {
    path: 'jwt',
    title: 'Depurador JWT · Utilidades',
    loadComponent: () => import('./pages/jwt/jwt').then((m) => m.Jwt),
  },
  {
    path: 'jira',
    title: 'Registro Jira · Utilidades',
    loadComponent: () => import('./pages/jira/jira').then((m) => m.Jira),
  },
  { path: '**', redirectTo: 'inicio' },
];
