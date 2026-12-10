# Docker

La imagen se construye en **dos pasos** (multi-stage) definidos en el [`Dockerfile`](../Dockerfile):

| Paso | Imagen base | Qué hace |
| --- | --- | --- |
| 1. `build` | `node:24-alpine` | Instala dependencias con `npm ci` y compila con `ng build --configuration production`. |
| 2. `runtime` | `nginx:1.27-alpine` | Sirve los archivos compilados y hace de proxy hacia Jira en `/jira-api/`. |

La imagen final solo contiene nginx y los archivos estáticos (sin Node ni `node_modules`).

## Archivos

| Archivo | Uso |
| --- | --- |
| `Dockerfile` | Definición de los dos pasos. |
| `docker/nginx.conf.template` | Configuración de nginx: SPA, caché, gzip y proxy `/jira-api/`. |
| `docker/05-jira-site-url.envsh` | Al arrancar, define `JIRA_SITE_URL` si no se pasó al contenedor. |
| `docker-compose.yml` | Construir y levantar con un solo comando. |
| `.dockerignore` | Excluye `node_modules`, `dist`, `.git`, etc. del contexto de construcción. |

## Requisitos

- Docker 20.10 o superior (Docker Desktop en Windows/macOS).
- Docker Compose v2 (`docker compose`), si quieres usar el archivo de Compose.

## Opción A: Docker Compose (recomendada)

Construir la imagen y levantar el contenedor:

```bash
docker compose up -d --build
```

Abrir <http://localhost:8080>.

Con tu servidor de Jira y otro puerto:

```bash
JIRA_SITE_URL=https://jira.miempresa.com PORT=9000 docker compose up -d --build
```

En PowerShell:

```powershell
$env:JIRA_SITE_URL = "https://jira.miempresa.com"; $env:PORT = "9000"; docker compose up -d --build
```

También puedes crear un archivo `.env` junto a `docker-compose.yml`:

```env
JIRA_SITE_URL=https://jira.miempresa.com
PORT=8080
```

Otros comandos:

```bash
docker compose logs -f      # ver los logs
docker compose ps           # estado y healthcheck
docker compose down         # detener y eliminar el contenedor
```

## Opción B: comandos de Docker

### Paso 1: construir la imagen (compila Angular)

```bash
docker build -t utilidades:latest .
```

Para compilar con la URL de tu Jira (se muestra en la pantalla «Registro Jira» y queda como URL por defecto del proxy):

```bash
docker build --build-arg JIRA_SITE_URL=https://jira.miempresa.com -t utilidades:latest .
```

Para ejecutar solo el paso de compilación (por ejemplo, para revisar errores del build):

```bash
docker build --target build -t utilidades:build .
```

### Paso 2: levantar el contenedor

```bash
docker run -d --name utilidades -p 8080:80 utilidades:latest
```

Abrir <http://localhost:8080>.

Para cambiar el Jira de destino sin volver a construir la imagen:

```bash
docker run -d --name utilidades -p 8080:80 -e JIRA_SITE_URL=https://jira.miempresa.com utilidades:latest
```

Otros comandos:

```bash
docker logs -f utilidades                  # ver los logs (muestra a dónde apunta el proxy)
docker stop utilidades && docker rm utilidades
docker image rm utilidades:latest
```

## Configuración de Jira

La pantalla **Registro Jira** llama a `/jira-api/rest/api/3/...`. En el contenedor, nginx reenvía esas
peticiones a `JIRA_SITE_URL` (igual que `proxy.conf.mjs` en `ng serve`), así el navegador no las bloquea por CORS.

| Dónde se define | Efecto |
| --- | --- |
| `--build-arg JIRA_SITE_URL=...` | Reemplaza la constante `JIRA_SITE_URL` de `src/app/core/jira-config.ts` al compilar: cambia el nombre del sitio que muestra la pantalla y la URL por defecto del proxy. |
| `-e JIRA_SITE_URL=...` | Cambia solo el destino del proxy al arrancar el contenedor, sin reconstruir. |
| Sin ninguno de los dos | Se usa el valor de la constante en `jira-config.ts`. |

El token y el correo **no** van en la imagen: cada usuario los escribe en la pantalla y se guardan en
`sessionStorage` del navegador (se borran al cerrar la pestaña).

> nginx resuelve el dominio de `JIRA_SITE_URL` al arrancar. Si el contenedor no puede resolverlo
> (por ejemplo, un servidor privado sin DNS accesible desde Docker), nginx no inicia y el error aparece
> en `docker logs utilidades`.

## Comprobaciones rápidas

```bash
curl -I http://localhost:8080/          # 200: la aplicación
curl -I http://localhost:8080/jira      # 200: las rutas de Angular cargan index.html
curl -I http://localhost:8080/jira-api/rest/api/3/serverInfo   # respuesta del servidor Jira
```
