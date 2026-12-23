# @guardbee/mcp-secret-scanner

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | **🇪🇸 Español** | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE)

Encuentra claves de API, contraseñas y claves privadas que han quedado en tus archivos, en tu historial de Git o en los registros de chat que los agentes de programación guardan en tu ordenador. Los valores se enmascaran en todos los informes. Funciona en tu equipo, sin cuenta ni clave de API.

## Instalación

**Claude Code**

```bash
claude mcp add guardbee-secret-scanner -- npx -y @guardbee/mcp-secret-scanner
```

**Claude Desktop, Cursor y otros clientes MCP**

```json
{
  "mcpServers": {
    "guardbee-secret-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-secret-scanner"]
    }
  }
}
```

**Sin un cliente MCP**

```bash
npx @guardbee/mcp-secret-scanner scan .
```

Requiere Node.js 18 o posterior.

## Pruébalo

Pregunta a tu asistente:

> ¿Hay secretos en este proyecto, incluido el historial de Git?

Obtienes un informe como este:

```
🔴 [CRITICAL] GitHub Personal Access Token
   File    : config.ts:1:23
   Match   : ghp_********************PZqZ
   Context : export const token = "ghp_********************PZqZ";
```

## Acceso y privacidad

| | |
|---|---|
| **Se conecta a** | Nada, salvo que ejecutes la CLI con `--verify`. Esa opción envía cada clave encontrada a su propio proveedor, una vez, para preguntar si sigue funcionando. Un asistente no puede usarla. |
| **Lee** | Los archivos, carpetas y repositorios Git que le indiques. `scan_agent_history` lee también los registros de chat de Claude Code, Codex, Gemini CLI y Continue en tu carpeta personal, solo cuando lo pides. |
| **Cambia** | Nada, salvo el archivo de referencia cuando usas `--write-baseline` (contiene hashes, no secretos) y el hook de Git cuando ejecutas `install-hook`. |
| **Envía a GuardBee** | Nada. Sin telemetría, sin cuenta. |
| **Al instalar** | No ejecuta scripts de instalación. |

Tu asistente ve el informe enmascarado: los cuatro primeros y los cuatro últimos caracteres de un valor, nunca el valor completo.

## Herramientas

| Herramienta | Úsala para |
|---|---|
| `scan_text` | Revisar un texto que pegues |
| `scan_file` | Revisar un archivo |
| `scan_directory` | Revisar una carpeta y todo lo que contiene |
| `scan_git` | Revisar los cambios preparados, o todas las líneas de todos los commits |
| `scan_agent_history` | Revisar los registros de chat de los agentes de programación en este ordenador |
| `list_patterns` | Ver todos los tipos de secreto que conoce |

## Qué encuentra

78 tipos de secreto, entre ellos:

| Tipo | Ejemplos |
|---|---|
| Nube y alojamiento | AWS, Google, Azure, DigitalOcean, Cloudflare, Vercel, Heroku, Fly.io |
| IA | OpenAI, Anthropic, Hugging Face, Groq, OpenRouter, Perplexity, Replicate |
| Código y paquetes | GitHub, GitLab, npm, PyPI, Docker Hub |
| Pagos | Stripe, Square, Shopify, iyzico, PayTR |
| Mensajería | Slack, Discord, Telegram, Twilio, SendGrid, Netgsm, İleti Merkezi |
| Bases de datos | Direcciones de PostgreSQL, MySQL, MongoDB y Redis que contienen una contraseña |
| Claves y tokens | Claves privadas (RSA, EC, OpenSSH, PGP), JWT, Vault, 1Password |

También avisa de valores de aspecto aleatorio guardados con un nombre como `client_secret`, aunque no conozca el proveedor (`high_entropy_secret`). Se ignoran los valores de ejemplo y las referencias como `${VAR}`.

## Tareas habituales

```bash
# Revisar cada commit a partir de ahora: añade un hook pre-commit de Git a este repositorio
npx @guardbee/mcp-secret-scanner install-hook
npx @guardbee/mcp-secret-scanner uninstall-hook

# Revisar solo lo que vas a incluir en el commit
npx @guardbee/mcp-secret-scanner scan --staged

# Revisar todos los commits: una clave borrada sigue en el historial
npx @guardbee/mcp-secret-scanner scan . --history
npx @guardbee/mcp-secret-scanner scan . --history=main..HEAD

# Aceptar los hallazgos de hoy y avisar después solo de los nuevos
npx @guardbee/mcp-secret-scanner scan . --write-baseline=.guardbee-secrets-baseline.json
npx @guardbee/mcp-secret-scanner scan . --baseline=.guardbee-secrets-baseline.json

# Revisar los registros de chat de los agentes de programación
npx @guardbee/mcp-secret-scanner scan --agent-history

# Preguntar a cada proveedor si la clave sigue funcionando y fallar solo con claves activas
npx @guardbee/mcp-secret-scanner scan . --verify --fail-on=live
```

`--verify` funciona con GitHub, GitLab, OpenAI, Anthropic, Slack, Stripe, Hugging Face, npm, SendGrid, Groq, OpenRouter y DigitalOcean.

Si el repositorio ya tiene un hook pre-commit, por ejemplo de Husky, `install-hook` no lo toca y muestra la línea que debes añadirle.

**¿Has encontrado una clave real?** Revócala primero en el proveedor. Borrarla del archivo no basta si alguna vez se incluyó en un commit, se subió o se pegó en un chat.

## Añade tus propios patrones

Escribe en un archivo JSON los formatos que solo usa tu empresa y pásalo con `--rules=secret-rules.json`, o indícalo en `guardbee.yml`:

```json
[
  { "id": "acme_token", "name": "Acme token", "pattern": "ACME-[0-9]{8}", "severity": "critical", "allowlist": ["ACME-0{8}"] }
]
```

`id` y `pattern` (una expresión regular de JavaScript) son obligatorios. `severity` es `high` si no la indicas, `allowlist` contiene patrones que se ignoran y `flags` admite `i`, `m`, `s` o `u`. Un error en el archivo detiene el análisis con un mensaje de error, así una regla rota nunca parece un resultado limpio. Tus patrones funcionan en la línea de comandos, no en las herramientas MCP.

## Úsalo en CI

```yaml
name: secret-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # necesario para --history
      - run: npx -y @guardbee/mcp-secret-scanner scan . --history --fail-on=high
```

| Opción | Por defecto | Efecto |
|---|---|---|
| `--fail-on=<level>` | `any` | Falla con hallazgos de esta gravedad o superior: `critical`, `high`, `medium`, `low`. `any` falla con cualquier hallazgo, `none` no falla nunca |
| `--format=json`, `--format=sarif` | `text` | `json` para scripts, `sarif` para el code scanning de GitHub y otras herramientas que leen SARIF |
| `--max-files=<n>` | `5000` | Se detiene después de este número de archivos |
| `--no-entropy` | desactivado | Omite la comprobación de valores de aspecto aleatorio |
| `--rules=<file.json>` | ninguno | Busca también tus propios patrones |
| `--max-commits=<n>` | todos | Limita hasta dónde retrocede `--history` |

Códigos de salida: `0` nada en el umbral o por encima, `1` se encontró algo, `2` argumentos incorrectos o un error.

Puedes guardar los ajustes en `guardbee.yml`; las opciones de la línea de comandos tienen prioridad:

```yaml
secret-scanner:
  fail-on: high
  max-files: 5000
  rules: ./secret-rules.json # tus propios patrones
  allowlist: # valores que se ignoran
    - "EXAMPLE_KEY"
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limitaciones

- Se puede pasar por alto un secreto de formato desconocido guardado con un nombre corriente.
- Se omiten los archivos de más de 1 MB, excepto `.jsonl`, `.ndjson`, `.ipynb` y `.log`, que se leen línea a línea.
- Busca credenciales, no datos personales. Para documentos y datos personales usa [document-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner).

## Ayuda y licencia

¿Un resultado erróneo o falta una comprobación? [Abre un issue](https://github.com/GuardBee/guardbee-mcp/issues) o pregunta en [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). Para informar de una vulnerabilidad, consulta [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). Para trabajar en el código, consulta [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE) © GuardBee
