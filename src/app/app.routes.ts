import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'texto' },
  {
    path: 'texto',
    title: 'Texto ↔ Base64 · Utilidades',
    loadComponent: () => import('./pages/texto-base64/texto-base64').then((m) => m.TextoBase64),
  },
  { path: '**', redirectTo: 'texto' },
];
