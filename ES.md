# GuardBee MCP

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | **🇪🇸 Español** | [🇩🇪 Deutsch](DE.md)

[![npm](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg?label=mcp-security-proxy)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![CI](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/GuardBee/guardbee-mcp/badge)](https://scorecard.dev/viewer/?uri=github.com/GuardBee/guardbee-mcp)
[![Socket](https://socket.dev/api/badge/npm/package/@guardbee/mcp-security-proxy)](https://socket.dev/npm/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![GuardBee/guardbee-mcp MCP server](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp/badges/score.svg)](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp)

Herramientas de seguridad gratuitas y de código abierto para asistentes y agentes de IA. Ocultan los datos personales y las contraseñas antes de que una IA los vea, bloquean instrucciones ocultas y buscan problemas de seguridad en tu código, tus paquetes y tus servidores MCP. Funcionan en tu propio ordenador.

MCP (Model Context Protocol) es la forma en que aplicaciones como Claude y Cursor se conectan a archivos, bases de datos y otras herramientas.

![Un agente llama a un CRM a través de GuardBee: los datos personales se enmascaran, se bloquea una inyección de prompt y se rechaza enviar datos fuera tras leer contenido no fiable y sensible](docs/demo.gif)

## Empieza aquí

**Protege la aplicación de IA que usas.** Este comando pone tus servidores MCP detrás de GuardBee y antes hace una copia de tus ajustes:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop   # o cursor, vscode, windsurf, …
```

Después reinicia la aplicación. Añade `--dry-run` para ver los cambios sin aplicarlos; `--undo` los deshace.

**Revisa tu proyecto.** No hace falta configurar nada:

```bash
npx -y @guardbee/mcp-secret-scanner scan . --history      # claves y contraseñas filtradas, también en el historial de Git
npx -y @guardbee/mcp-owasp-scan scan . --fail-on=high     # un servidor MCP frente al OWASP MCP Top 10
npx -y @guardbee/mcp-config-auditor discover              # los servidores MCP instalados en este ordenador
```

**Da las comprobaciones a tu asistente**, y pídeselas sin más:

```bash
claude mcp add guardbee-security-suite -- npx -y @guardbee/security-suite serve
```

Los contenedores, Helm, los IDE, los hooks para agentes de programación y la CI están en [INSTALL.md](INSTALL.md).

## Privacidad

- **Sin telemetría.** Los paquetes no envían datos de uso a GuardBee.
- **No necesitas cuenta**, salvo para los tres paquetes que trabajan con tu cuenta de GuardBee.
- **Sin scripts de instalación** en los paquetes de GuardBee. Los modelos locales opcionales usan `onnxruntime-node`, que sí tiene uno.
- La página de cada paquete indica a qué se conecta, qué lee y qué cambia.

## Paquetes

### Protege una IA en funcionamiento

| Paquete | Qué hace o revisa |
|---|---|
| [security-proxy](packages/security-proxy/ES.md) | Se sitúa entre tu aplicación de IA y sus servidores MCP: oculta datos personales, bloquea ataques y guarda un registro |
| [db-gateway](packages/db-gateway/ES.md) | Permite que una IA trabaje con tu base de datos sin ver todo lo que contiene |
| [injection-model](packages/injection-model/ES.md) | Un pequeño modelo local que reconoce ataques contra la IA |
| [ner](packages/ner/ES.md) | Encuentra nombres en textos en turco para poder enmascararlos |

### Revisa muchas cosas a la vez

| Paquete | Qué hace o revisa |
|---|---|
| [security-suite](packages/security-suite/ES.md) | 31 comprobaciones en una sola instalación |
| [owasp-scan](packages/owasp-scan/ES.md) | Un servidor MCP frente al OWASP MCP Top 10 |

### Revisa tu código

| Paquete | Qué hace o revisa |
|---|---|
| [secret-scanner](packages/secret-scanner/ES.md) | Claves y contraseñas en archivos y en el historial de Git |
| [ai-code-scanner](packages/ai-code-scanner/ES.md) | Uso inseguro de modelos de IA en el código |
| [agent-graph-auditor](packages/agent-graph-auditor/ES.md) | Qué agente puede llegar a qué herramienta peligrosa |
| [a2a-auditor](packages/a2a-auditor/ES.md) | Agentes Agent2Agent (A2A) |
| [memory-poisoning-scanner](packages/memory-poisoning-scanner/ES.md) | Memoria de agentes que otros pueden envenenar |
| [unbounded-consumption-auditor](packages/unbounded-consumption-auditor/ES.md) | Código que puede generar una factura de IA enorme |
| [reverse-shield](packages/reverse-shield/ES.md) | Qué revela tu aplicación publicada |

### Revisa los servidores MCP que escribes

| Paquete | Qué hace o revisa |
|---|---|
| [mcp-server-auditor](packages/mcp-server-auditor/ES.md) | Código inseguro en un servidor MCP |
| [tool-poisoning-scanner](packages/tool-poisoning-scanner/ES.md) | Descripciones de herramientas engañosas |
| [oauth-auditor](packages/oauth-auditor/ES.md) | Errores de inicio de sesión y tokens en un servidor MCP |
| [audit-gap-auditor](packages/audit-gap-auditor/ES.md) | Registros ausentes o inseguros en un servidor MCP |
| [context-oversharing-auditor](packages/context-oversharing-auditor/ES.md) | Herramientas que revelan demasiado |
| [elicitation-auditor](packages/elicitation-auditor/ES.md) | Formas inseguras de pedir información a los usuarios |

### Revisa lo que instalas

| Paquete | Qué hace o revisa |
|---|---|
| [mcp-config-auditor](packages/mcp-config-auditor/ES.md) | Cómo están configurados tus servidores MCP |
| [rug-pull-detector](packages/rug-pull-detector/ES.md) | Servidores MCP que cambian después de aprobarlos |
| [toxic-flow-auditor](packages/toxic-flow-auditor/ES.md) | Herramientas que se pueden combinar para robar datos |
| [dependency-auditor](packages/dependency-auditor/ES.md) | Paquetes con fallos de seguridad conocidos |
| [slopsquat-scanner](packages/slopsquat-scanner/ES.md) | Nombres de paquetes que no existen |
| [model-scanner](packages/model-scanner/ES.md) | Archivos de modelos de IA que pueden ejecutar código |

### Revisa documentos y prompts

| Paquete | Qué hace o revisa |
|---|---|
| [prompt-injection-scanner](packages/prompt-injection-scanner/ES.md) | Instrucciones ocultas en documentos y páginas web |
| [prompt-leak-scanner](packages/prompt-leak-scanner/ES.md) | Claves y datos personales en prompts |
| [document-scanner](packages/document-scanner/ES.md) | Datos personales en PDF e imágenes |
| [threat-rules](packages/threat-rules/ES.md) | Textos frente a ataques conocidos contra agentes de IA |

### Revisa sitios web, dominios y servidores

| Paquete | Qué hace o revisa |
|---|---|
| [ssl-inspector](packages/ssl-inspector/ES.md) | Certificados y ajustes de TLS |
| [dns-intelligence](packages/dns-intelligence/ES.md) | Ajustes de DNS y correo |
| [vector-store-scanner](packages/vector-store-scanner/ES.md) | Bases de datos vectoriales abiertas sin contraseña |
| [llm-redteam](packages/llm-redteam/ES.md) | Si se puede engañar a un chatbot |

### Usa tu cuenta de GuardBee

| Paquete | Qué hace o revisa |
|---|---|
| [vulnerability-scanner](packages/vulnerability-scanner/ES.md) | Tu sitio web, con un análisis de GuardBee |
| [compliance-checker](packages/compliance-checker/ES.md) | KVKK, RGPD y CCPA |
| [security-engineer](packages/security-engineer/ES.md) | Correcciones para los hallazgos de GuardBee |

### Vigila tu uso de Claude

| Paquete | Qué hace o revisa |
|---|---|
| [claude-usage-guard](packages/claude-usage-guard/ES.md) | En qué se va tu límite de Claude y si algo más lo usa |
| [token-optimizer](packages/token-optimizer/ES.md) | Por qué Claude Code usa tantos tokens y cómo reducirlos |

### Para desarrolladores

| Paquete | Qué hace o revisa |
|---|---|
| [guard-core](packages/guard-core/ES.md) | Las reglas de detección, como biblioteca |
| [telemetry](packages/telemetry/ES.md) | Ya no lo usa ningún paquete |

Qué funciona con qué sistemas, lenguajes y tipos de conexión está en la [matriz de capacidades](docs/capability-matrix.md).

## Qué tal funciona

Publicamos nuestros datos de prueba y los resultados, también donde otras herramientas lo hacen mejor.

| Prueba | Qué se midió | Resultado |
|---|---|---|
| [Datos personales en turco](packages/pii-bench) | Números de identidad, tarjeta y teléfono, IBAN, correo y más | Los encuentra todos; el 8.1% de los documentos limpios da una falsa alarma |
| [Nombres](packages/pii-bench) | Nombres turcos difíciles, con el modelo opcional | Puntuación F1 de 97.1 sobre 100 |
| [Instrucciones ocultas](packages/injection-bench) | Ataques detectados por las reglas incluidas | 17% en turco, 12% en inglés, sin falsas alarmas |
| [Instrucciones ocultas](packages/injection-bench) | Con el [modelo local](packages/injection-model/README.md) opcional | muchas falsas alarmas en textos cortos; no recomendado por ahora |
| [Ataques a MCP](packages/mcp-bench) | Descripciones de herramientas engañosas detectadas por las reglas | 33%. `mcp-guardian` detecta el 47%, con más falsas alarmas |
| [Velocidad](packages/gateway-bench) | Tiempo que añade el gateway a una llamada pequeña | Unos 0.4 ms en un Apple M1 Max |

Hemos hecho estas pruebas nosotros mismos y algunas son pequeñas, así que tómalas como una comparación, no como una promesa. Cada página explica sus límites.

También hay una [lista de notas de seguridad](https://guardbee.github.io/guardbee-mcp/) de los servidores del MCP Registry oficial.

## Más

- [Ejemplos](examples): ajustes listos, configuraciones de clientes y archivos de CI. [examples/demo](examples/demo) ejecuta la demo que se ve arriba.
- [Documentación del proxy](docs/proxy) y el [archivo lock](docs/lockfile.md) que detecta cuándo cambia un servidor MCP
- [CHANGELOG.md](CHANGELOG.md) del proyecto, y un `CHANGELOG.md` en cada paquete

## Ayuda

Pregunta en [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) o [abre un issue](https://github.com/GuardBee/guardbee-mcp/issues). Informa de los problemas de seguridad en privado, como se describe en [SECURITY.md](SECURITY.md).

## Desarrollo

```bash
pnpm install
pnpm build
pnpm test
```

Los paquetes están en `packages/` y usan workspaces de pnpm y Turborepo. Añade un changeset (`pnpm changeset`) al pull request que cambie un paquete; la publicación es automática tras fusionar el pull request de versión. Consulta [CONTRIBUTING.md](CONTRIBUTING.md).

Los paquetes con versión 1.0 o posterior siguen el [versionado semántico](https://semver.org): los comandos, nombres de herramientas, ajustes y funciones exportadas solo se rompen en una nueva versión mayor. Las versiones menores pueden traer comprobaciones nuevas, así que un análisis puede avisar de más cosas que antes. Los paquetes 0.x pueden cambiar entre versiones menores.

Los servidores admiten las versiones de MCP 2026-07-28 y 2025-11-25.

## Licencia

[MIT](LICENSE)
