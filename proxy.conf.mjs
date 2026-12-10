// Proxy de `ng serve`: reenvía /jira-api/* al servidor Jira para evitar el bloqueo CORS del navegador.
// La URL se toma de la constante JIRA_SITE_URL en src/app/core/jira-config.ts.
import { readFileSync } from 'node:fs';

const config = readFileSync(new URL('./src/app/core/jira-config.ts', import.meta.url), 'utf8');
const target = /JIRA_SITE_URL\s*=\s*['"]([^'"]+)['"]/.exec(config)?.[1];

if (!target) {
  throw new Error('No se encontró JIRA_SITE_URL en src/app/core/jira-config.ts');
}

export default {
  '/jira-api': {
    target,
    secure: true,
    changeOrigin: true,
    pathRewrite: { '^/jira-api': '' },
    rewrite: (path) => path.replace(/^\/jira-api/, ''),
    // Jira rechaza peticiones con Origin de otro dominio (verificación XSRF)
    headers: { 'X-Atlassian-Token': 'no-check' },
    configure: (proxy) => {
      proxy.on('proxyReq', (req) => {
        req.removeHeader('origin');
        req.removeHeader('referer');
        req.removeHeader('cookie');
      });
    },
  },
};
