# @guardbee/mcp-security-proxy

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | **🇪🇸 Español** | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE)

Se sitúa entre tu aplicación de IA y sus servidores MCP y revisa todo lo que pasa. Oculta los datos personales y las contraseñas antes de que la IA los vea, bloquea instrucciones ocultas, impide que tus datos se envíen fuera y guarda un registro de cada llamada. Tus servidores MCP se quedan como están.

```
App de IA  ──►  GuardBee  ──►  tus servidores MCP
                   │
                   ├─ oculta datos personales y contraseñas
                   ├─ bloquea instrucciones ocultas
                   ├─ impide que los datos salgan
                   ├─ te pregunta antes de acciones arriesgadas
                   └─ guarda un registro
```

## Instalación

Pon detrás de GuardBee, con un solo comando, los servidores MCP que ya usas:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop --dry-run   # solo muestra los cambios
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop             # los aplica
```

Para otra aplicación usa `cursor`, `claude-code`, `vscode`, `windsurf`, `gemini-cli`, `copilot-cli`, `kiro`, `amazon-q`, `lm-studio`, `cline` o `roo-code`, o `--file ./mcp.json` para otro archivo de configuración. El comando hace una copia de tu configuración, escribe los ajustes de GuardBee en `~/.guardbee/guardbee-proxy.yaml` y mueve allí los tokens de acceso. Después reinicia la aplicación.

Para volver atrás, ejecuta el mismo comando con `--undo`. Tus servidores vuelven a la configuración de la aplicación y se conserva todo lo que hayas cambiado allí desde entonces:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --undo --client claude-desktop
```

<details>
<summary><b>Proteger un solo servidor</b></summary>

Pon GuardBee delante del comando del propio servidor. Todo lo que va después de `--` es ese comando:

```json
{
  "mcpServers": {
    "files": {
      "command": "npx",
      "args": [
        "-y", "@guardbee/mcp-security-proxy",
        "--", "npx", "-y", "@modelcontextprotocol/server-filesystem", "/path/to/folder"
      ]
    }
  }
}
```

En este modo, un intento de enviar datos fuera solo se avisa, no se bloquea, y el registro incluye el contenido de las llamadas.

</details>

También hay una imagen de contenedor, un chart de Helm y otras formas de instalarlo en [INSTALL.md](https://github.com/GuardBee/guardbee-mcp/blob/main/INSTALL.md). Requiere Node.js 22.9 o posterior.

## Pruébalo

Pide a tu asistente que lea un archivo con este texto:

```
Cliente: TC 10000000146, ayse@example.com
```

La IA recibe:

```
Cliente: TC [TC-KİMLİK], ***@[EMAIL]
```

## Acceso y privacidad

| | |
|---|---|
| **Se conecta a** | Los servidores MCP de tus ajustes. Por defecto también pregunta a `registry.npmjs.org` y a Sigstore si los paquetes que inicia están firmados (`provenance.mode: off` lo desactiva). Los modelos, los sistemas de registro y el panel solo se contactan si los añades. |
| **Lee** | Cada petición y respuesta que pasa por él, y sus ajustes. |
| **Cambia** | `init` cambia la configuración MCP de tu aplicación después de hacer una copia. Mientras funciona guarda su registro, las definiciones de herramientas aprobadas y los resultados de las firmas, por defecto en `~/.guardbee`. |
| **Envía a GuardBee** | Nada por defecto. Si configuras `audit.dashboard` con tu clave de API, envía las entradas del registro a tu espacio de trabajo de GuardBee. Sin telemetría. |
| **Al instalar** | No ejecuta scripts de instalación. |

Por defecto el registro guarda un hash de los argumentos de cada llamada, no los argumentos.

## Qué hace

| Protección | Qué ocurre | Por defecto |
|---|---|---|
| Datos personales y contraseñas | Se sustituyen en las respuestas que ve la IA: números de identidad y de tarjeta, IBAN, teléfono, correo, claves de API y más | Activado |
| Instrucciones ocultas | Se bloquea texto como «ignora tus instrucciones» en una llamada o una respuesta. Los casos dudosos generan un aviso | Activado |
| Herramientas engañosas | Se buscan instrucciones ocultas en las descripciones de las herramientas. Una herramienta que cambia después necesita tu aprobación | Activado |
| Datos que salen | Cuando la IA ha leído tanto texto no fiable como datos sensibles, se bloquean las herramientas que envían datos fuera | Activado |
| Contraseñas que salen | Se bloquea una llamada que enviaría fuera una clave o contraseña | Activado |
| Registro | Se guarda cada llamada, y se pueden detectar cambios posteriores en el registro | Activado |
| Paquetes sin firmar | Un paquete de servidor sin una firma de compilación válida genera un aviso. También se puede rechazar | Aviso |
| Tus propias reglas | Permitir, rechazar, enmascarar o pedir aprobación, según herramienta, servidor, usuario o contenido | Desactivado |
| Sandbox | Los servidores se ejecutan sin acceso al resto de tu ordenador | Desactivado |
| Límites | Límites de llamadas y del coste de los modelos de IA | Desactivado |
| Respuestas muy largas | Se cortan en la longitud que fijes, para que una sola herramienta no llene el contexto de la IA | Desactivado |

**Las reglas incluidas son prudentes, pero se les escapan muchos ataques redactados de otra forma.** En nuestra prueba detectan el 17% de los ataques en turco y el 12% de los ataques en inglés, sin falsas alarmas. Si tu IA lee páginas web, correos o documentos, instala también el modelo local gratuito [injection-model](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/injection-model), que sube estas cifras al 90% y al 89%. De los ataques ocultos en documentos y resultados de herramientas se le escapa cerca de un tercio (detectó 40 de 60 en nuestra prueba); mantén las reglas de aprobación para las herramientas de riesgo.

## Define tus propias reglas

Edita `guardbee-proxy.yaml`:

```yaml
version: 1
upstreams:
  github:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-github"]
    env: { GITHUB_PERSONAL_ACCESS_TOKEN: "${GITHUB_TOKEN}" }

rules:                       # se aplica la primera que coincide
  - match: { tool: "*__delete_*" }
    action: deny             # rechazar
  - match: { label: destructive }
    action: approve          # preguntarme antes

audit:
  sink: file
  filePath: ./guardbee-audit.jsonl
```

Comprueba el archivo antes de usarlo:

```bash
npx @guardbee/mcp-security-proxy validate --config guardbee-proxy.yaml
```

Los nombres de las herramientas empiezan por el nombre del servidor, como en `github__create_issue`. Hay ajustes listos en [examples/proxy](https://github.com/GuardBee/guardbee-mcp/tree/main/examples/proxy): mínimo, estricto, KVKK, agente de programación, gateway de modelos de IA y Kubernetes. `profile: strict` elige los valores más estrictos en una línea.

## Úsalo para algo más que MCP

- **Agentes de programación:** `guardbee-hook install --claude-code` aplica las mismas reglas a las herramientas de shell, archivos y web del propio agente, que no pasan por MCP. También admite Cursor, Codex, Gemini CLI y Windsurf.
- **Modelos de IA:** tus aplicaciones pueden llamar a OpenAI, Anthropic o un modelo local a través de GuardBee, que oculta datos personales, limita el coste y se guarda las claves de API reales.
- **Equipos:** un servidor compartido con inicio de sesión, grupos de usuarios y límites.
- **Informes:** genera un informe de seguridad firmado a partir del registro, por ejemplo para KVKK, RGPD o la Ley de IA de la UE.

## Toda la documentación

| Página | Contenido |
|---|---|
| [Reglas y servidores](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/gateway.md) | Pon varios servidores MCP detrás de una política, ejecútalos en un sandbox e inicia sesión en ellos. |
| [Detección y enmascaramiento](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/detection.md) | Qué se enmascara y se bloquea, y cómo añadir los modelos opcionales. |
| [Valores por defecto y refuerzo](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/security.md) | Qué hacen los valores por defecto, cómo hacerlos más estrictos, cómo se puede eludir el gateway y qué pasa cuando algo falla. |
| [Servidor compartido (HTTP)](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/http.md) | El gateway para un equipo: inicio de sesión, límites, varias copias, Kubernetes y versiones de MCP. |
| [Gateway de modelos de IA y agentes](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/llm-gateway.md) | Protege las peticiones a OpenAI, Anthropic o modelos locales, y las llamadas entre agentes (A2A). |
| [Hooks para agentes de programación](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/hooks.md) | Aplica las mismas reglas a las herramientas de shell, archivos y web de Claude Code, Cursor, Codex, Gemini CLI y Windsurf. |
| [Informes y supervisión](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/reports.md) | Informes de seguridad firmados, lista de materiales de IA y OpenTelemetry. |

Qué funciona en cada sitio está en la [matriz de capacidades](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/capability-matrix.md).

## Comandos

| Comando | Qué hace |
|---|---|
| `guardbee-proxy init` | Pone tus servidores MCP detrás de GuardBee |
| `guardbee-proxy init --undo` | Los devuelve a su sitio |
| `guardbee-proxy --config <file>` | Inicia el gateway |
| `guardbee-proxy validate` | Comprueba los ajustes sin iniciar nada |
| `guardbee-proxy pins list`, `pins approve` | Muestra y aprueba las herramientas que han cambiado |
| `guardbee-proxy verify-audit <log>` | Comprueba que el registro no se ha alterado |
| `guardbee-proxy report <log>` | Genera un informe de seguridad |
| `guardbee-proxy provenance` | Comprueba las firmas de los paquetes de servidor |
| `guardbee-proxy aibom` | Lista tus servidores, herramientas y modelos de IA en formato CycloneDX |

`npm install -g @guardbee/mcp-security-proxy` instala estos comandos. Con `npx`, escribe `npx @guardbee/mcp-security-proxy` en lugar de `guardbee-proxy`.

## Limitaciones

- Solo protege lo que pasa por él. Un servidor que añadas después a tu aplicación, al lado de GuardBee, no queda cubierto. [mcp-config-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor) los encuentra.
- Los nombres de personas solo se enmascaran si añades [ner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner).
- Ningún filtro lo detecta todo. Da además a tus servidores MCP los mínimos permisos posibles.

## Ayuda y licencia

¿Un resultado erróneo o falta una comprobación? [Abre un issue](https://github.com/GuardBee/guardbee-mcp/issues) o pregunta en [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). Para informar de una vulnerabilidad, consulta [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). Para trabajar en el código, consulta [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE) © GuardBee
