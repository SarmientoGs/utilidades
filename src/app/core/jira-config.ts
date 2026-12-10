/**
 * Configuración de Jira.
 *
 * JIRA_SITE_URL: URL de tu servidor Jira. Cámbiala aquí; el proxy de `ng serve`
 * (proxy.conf.mjs) lee este mismo valor, así que hay que reiniciar `ng serve` al cambiarla.
 */
export const JIRA_SITE_URL = 'https://tuempresa.atlassian.net';

/** Prefijo que el proxy de desarrollo reenvía a JIRA_SITE_URL (evita el bloqueo CORS). */
export const JIRA_PROXY_PREFIX = '/jira-api';
