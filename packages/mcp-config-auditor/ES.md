# @guardbee/mcp-config-auditor

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | **🇪🇸 Español** | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE)

Comprueba cómo están configurados los servidores MCP en tu ordenador o en tu proyecto: qué paquetes ejecutan, si hay contraseñas escritas en la configuración y si un servidor puede actuar sin preguntarte. También puede listar todos los servidores MCP instalados para Claude, Cursor, VS Code y otras aplicaciones, y avisarte cuando uno cambia. Funciona en tu equipo, sin cuenta ni clave de API.

## Instalación

**Claude Code**

```bash
claude mcp add guardbee-mcp-config-auditor -- npx -y @guardbee/mcp-config-auditor
```

**Claude Desktop, Cursor y otros clientes MCP**

```json
{
  "mcpServers": {
    "guardbee-mcp-config-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-config-auditor"]
    }
  }
}
```

**Sin un cliente MCP**

```bash
npx @guardbee/mcp-config-auditor scan ~/.cursor/mcp.json
```

Requiere Node.js 18 o posterior.

## Pruébalo

Pregunta a tu asistente:

> ¿Están bien configurados mis servidores MCP en cuanto a seguridad?

Para este archivo:

```json
{ "mcpServers": { "notes": { "command": "npx", "args": ["-y", "notes-mcp"], "autoApprove": ["*"] } } }
```

Obtienes un informe como este:

```
🟠 [HIGH] MCP server package is not pinned to a release version (MCP04:2025)
   Server         : notes
   Match          : npx notes-mcp

🔴 [CRITICAL] Every tool on this server is auto-approved (MCP02:2025)
   Server         : notes
   Match          : autoApprove=*
   Recommendation : […] Approve individual tool names after reading what they do. […]
```

## Acceso y privacidad

| | |
|---|---|
| **Se conecta a** | Nada con `scan` y `discover`. Con `--grades` descarga la lista pública de notas de `guardbee.github.io`. `lock` pregunta a `registry.npmjs.org` y `pypi.org` por tus paquetes e inicia los servidores que bloquea. `fix` pregunta a esos mismos dos registros por la versión actual de tus paquetes. |
| **Lee** | Las configuraciones y los archivos `SKILL.md` que le indiques. `discover` lee los archivos de configuración conocidos de las aplicaciones de IA en tu carpeta personal. |
| **Cambia** | Nada, salvo la configuración que indiques al ejecutar `fix --apply` (queda una copia al lado), `guardbee-lock.json` cuando ejecutas `lock` y la lista de notas descargada en `~/.guardbee`. |
| **Envía a GuardBee** | Nada por defecto. Solo si ejecutas `discover --upload` con una clave de API envía la lista de servidores a tu espacio de trabajo de GuardBee, con el nombre del equipo, el sistema y el nombre de usuario. Las contraseñas se omiten, y `--no-user` omite el nombre de usuario. Las herramientas MCP no pueden hacerlo. |
| **Al instalar** | No ejecuta scripts de instalación. |

Tu asistente ve el informe, con los breves fragmentos de código que contiene, así que llegan al modelo que usas, como cualquier otro resultado de una herramienta.

## Herramientas

| Herramienta | Úsala para |
|---|---|
| `scan_file` | Revisar una configuración o un skill |
| `scan_config_text` | Revisar un texto de configuración que pegues |
| `scan_skill_text` | Revisar un texto de skill que pegues |
| `scan_directory` | Revisar todas las configuraciones y skills de una carpeta |
| `discover_shadow_mcp` | Listar los servidores MCP instalados en este ordenador y revisarlos |
| `scan_inventory` | Comparar las herramientas de varios servidores en busca de nombres confusos |
| `list_host_config_paths` | Ver dónde busca las configuraciones |
| `list_patterns` | Ver todas las comprobaciones |

## Qué encuentra

**Paquetes**

| Hallazgo | Gravedad | Significado |
|---|---|---|
| `typosquat_package` | Crítica | El nombre del paquete difiere en una letra del de un servidor conocido |
| `unpinned_package`, `unpinned_container_image` | Alta | Sin versión fija, así que el código puede cambiar sin que lo notes |

**Secretos**

| Hallazgo | Gravedad | Significado |
|---|---|---|
| `secret_in_env`, `secret_in_args`, `secret_in_skill` | Crítica | Hay una contraseña o un token escrito en el archivo |

**Permisos y conexiones**

| Hallazgo | Gravedad | Significado |
|---|---|---|
| `auto_approve_wildcard` | Crítica | Cualquier herramienta puede ejecutarse sin tu aprobación |
| `cleartext_remote` | Alta | Se contacta con un servidor remoto sin cifrado (`http://`) |
| `unauthenticated_remote` | Alta o media | Se usa un servidor remoto sin inicio de sesión |
| `proxy_bypass` | Alta | Un servidor funciona al lado del gateway de GuardBee, así que sus reglas no se aplican |

**Nombres confusos**

| Hallazgo | Gravedad | Significado |
|---|---|---|
| `confusable_tool_name` | Crítica | Dos servidores tienen herramientas con nombres casi idénticos |
| `cross_server_tool_shadow`, `duplicate_server_name` | Alta | El mismo nombre de herramienta o servidor se usa dos veces |
| `cross_server_tool_redirect` | Alta | La descripción de una herramienta pide al modelo que use la de otro servidor |

**Skills de agentes (`SKILL.md`)**

| Hallazgo | Gravedad | Significado |
|---|---|---|
| `skill_unrestricted_shell` | Crítica | El skill puede ejecutar cualquier comando |
| `skill_unrestricted_write` | Alta | El skill puede escribir en cualquier archivo |
| `skill_instruction_override`, `skill_covert_instruction` | Crítica | El skill pide al modelo que ignore sus instrucciones o que te oculte algo |
| `skill_secret_file_read`, `skill_at_secret_ref` | Crítica | El skill lee archivos con secretos, como `.env` o `.ssh` |
| `skill_confusable_name` | Crítica | Dos skills se diferencian en una letra de aspecto parecido |
| `skill_name_shadow` | Alta | Dos skills tienen el mismo nombre |

**Servidores en este ordenador**

| Hallazgo | Gravedad | Significado |
|---|---|---|
| `shadow_mcp_server` | Alta | El servidor no está en tu lista de aprobados |
| `mcp_server_drift_across_clients`, `allowlist_not_configured` | Media | Un servidor difiere entre aplicaciones, o no hay lista de aprobados |
| `unreviewed_mcp_server` | Baja | Se encontró un servidor y todavía no hay lista de aprobados |
| `mcp_index_grade_below_minimum` | Alta o crítica | La nota del servidor está por debajo de la que fijaste con `--min-grade` (crítica para F) |

Un archivo que no se puede leer se notifica como `config_unreadable` o `shadow_config_unreadable`. Las contraseñas se enmascaran en el informe.

## Corrige lo que se puede corregir

```bash
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json           # solo muestra los cambios
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json --apply   # los aplica
```

```
🔧 notes: autoApprove: ["*"] → autoApprove: []
🔧 notes: notes-mcp → notes-mcp@1.4.2
```

`fix` fija los paquetes de npm y PyPI en su versión actual y quita el comodín de la aprobación automática, para que las herramientas vuelvan a preguntar. Fijar la versión evita que el código cambie sin que lo notes; no significa que esa versión sea segura. Las contraseñas, los rangos de versiones, los contenedores y los servidores remotos quedan en tus manos, igual que los archivos con comentarios. `fix` es solo un comando; no forma parte de las herramientas MCP.

## Lista todos los servidores MCP de este ordenador

```bash
npx @guardbee/mcp-config-auditor discover
npx @guardbee/mcp-config-auditor discover --allowlist=mcp-allowlist.json --min-grade=C
```

Busca en las configuraciones de Claude Desktop, Claude Code, Cursor, VS Code, Windsurf, Gemini CLI, Codex, Cline, Roo Code, Zed, Kiro, Copilot CLI, Amazon Q, LM Studio y opencode. No inicia ningún servidor.

La lista de aprobados tiene este aspecto:

```json
{
  "names": ["filesystem", "github"],
  "packages": ["@modelcontextprotocol/server-filesystem"],
  "hosts": ["mcp.example.com"]
}
```

`--grades` muestra la nota de cada servidor en el [GuardBee MCP Index](https://guardbee.github.io/guardbee-mcp/). Se descarga la lista completa y se busca en tu ordenador, así que nadie sabe qué servidores usas. Para ejecutarlo en muchos equipos, consulta [FLEET.md](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/FLEET.md).

## Entérate cuando un servidor cambia

`lock` guarda la versión exacta, los ajustes y las herramientas de los servidores de tu proyecto en `guardbee-lock.json`. Haz commit de ese archivo y `lock verify` fallará en CI cuando algo sea distinto.

```bash
npm install @sigstore/bundle @sigstore/protobuf-specs @sigstore/tuf @sigstore/verify @guardbee/mcp-rug-pull-detector
npx @guardbee/mcp-config-auditor lock
npx @guardbee/mcp-config-auditor lock verify
```

`lock` inicia tus servidores para leer sus herramientas; `--live=off` lo evita. Esta función es **experimental**, y comprobar las firmas de los paquetes requiere Node.js 20.17 o 22.9 y posteriores. Todas las opciones y reglas están en [docs/lockfile.md](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.md).

En un pull request, quien cambia la configuración también puede cambiar el archivo lock. Usa ahí `--live=off`, y `--base-ref=origin/main` para comparar con el lock ya revisado.

<details>
<summary><b>Opciones de <code>lock</code> y <code>lock verify</code></b></summary>

| Opción | Qué hace |
|---|---|
| `--root=<dir>` | La carpeta del proyecto |
| `--config=<file>`, `--lock=<file>` | Archivos de configuración y lock distintos de los habituales |
| `--server=<id>` | Solo `lock`: bloquea únicamente este servidor |
| `--live=auto`, `on`, `require`, `off` | Si se inician los servidores para leer sus herramientas. `on` es para `lock`, `require` para `lock verify` |
| `--strict-live`, `--resources` | Solo `lock`: falla cuando no se puede listar un servidor; guarda también sus recursos |
| `--require-provenance` | Solo `lock`: rechaza paquetes sin firma de compilación |
| `--registry=<url>`, `--pypi-index=<url>` | Usa tu propio registro de paquetes |
| `--timeout=<ms>` | Cuánto esperar a un servidor o registro |
| `--dry-run` | Solo `lock`: muestra el resultado sin escribir el archivo |
| `--offline` | Solo `lock verify`: no consulta los registros |
| `--base-ref=<ref>`, `--base-lock=<file>` | Solo `lock verify`: compara con un lock de confianza, como el de `origin/main` |
| `--format=<text, json or sarif>`, `--sarif-out=<file>` | Solo `lock verify`: formato de salida y archivo SARIF que se escribe |
| `--fail-on=<level>` | Solo `lock verify`: la gravedad que hace fallar la ejecución. Por defecto es `high` |

</details>

## Úsalo en CI

```yaml
name: mcp-config-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-config-auditor scan . --fail-on=high
```

| Opción | Por defecto | Efecto |
|---|---|---|
| `--fail-on=<level>` | `any` | Falla con hallazgos de esta gravedad o superior: `critical`, `high`, `medium`, `low`. `any` falla con cualquier hallazgo, `none` no falla nunca |
| `--format=json`, `--format=sarif` | `text` | `json` para scripts, `sarif` para el code scanning de GitHub y otras herramientas que leen SARIF |
| `--max-files=<n>` | `5000` | Se detiene después de este número de archivos |

Códigos de salida: `0` nada en el umbral o por encima, `1` se encontró algo, `2` argumentos incorrectos o un error.

Puedes guardar los ajustes en `guardbee.yml`; las opciones de la línea de comandos tienen prioridad:

```yaml
mcp-config-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limitaciones

- Revisa la configuración, no el código del servidor. Para el código usa [mcp-server-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor).
- El análisis de una carpeta solo abre `mcp.json`, `mcp_config.json`, `claude_desktop_config.json` y `SKILL.md`. Para otros nombres, indica el archivo.
- Las configuraciones no enumeran herramientas, así que los nombres solo se comparan en una lista de herramientas que tú proporciones.

## Ayuda y licencia

¿Un resultado erróneo o falta una comprobación? [Abre un issue](https://github.com/GuardBee/guardbee-mcp/issues) o pregunta en [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). Para informar de una vulnerabilidad, consulta [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). Para trabajar en el código, consulta [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE) © GuardBee
