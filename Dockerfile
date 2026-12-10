# syntax=docker/dockerfile:1

# ============================================================
# Paso 1: compilar la aplicación Angular
# ============================================================
FROM node:24-alpine AS build
WORKDIR /app

# Dependencias primero para aprovechar la caché de capas
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .

# URL de Jira (opcional). Si se indica, reemplaza la constante JIRA_SITE_URL
# de src/app/core/jira-config.ts antes de compilar.
ARG JIRA_SITE_URL=""
RUN if [ -n "$JIRA_SITE_URL" ]; then \
      sed -i "s#export const JIRA_SITE_URL = '.*';#export const JIRA_SITE_URL = '${JIRA_SITE_URL}';#" src/app/core/jira-config.ts; \
    fi \
 && sed -n "s#^export const JIRA_SITE_URL = '\(.*\)';#\1#p" src/app/core/jira-config.ts > /tmp/jira-site-url \
 && npx ng build --configuration production

# ============================================================
# Paso 2: servir la aplicación con nginx
# ============================================================
FROM nginx:1.27-alpine AS runtime

# Archivos compilados
COPY --from=build /app/dist/utilidades/browser /usr/share/nginx/html

# Configuración de nginx: la plantilla se procesa al arrancar con envsubst
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template

# URL de Jira por defecto (la compilada); se puede cambiar con -e JIRA_SITE_URL=...
COPY --from=build /tmp/jira-site-url /etc/nginx/jira-site-url
COPY docker/05-jira-site-url.envsh /docker-entrypoint.d/05-jira-site-url.envsh
RUN chmod +x /docker-entrypoint.d/05-jira-site-url.envsh

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/ || exit 1
