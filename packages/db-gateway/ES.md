# @guardbee/mcp-db-gateway

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | **🇪🇸 Español** | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-db-gateway.svg)](https://www.npmjs.com/package/@guardbee/mcp-db-gateway)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-db-gateway.svg)](https://www.npmjs.com/package/@guardbee/mcp-db-gateway)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Smithery](https://smithery.ai/badge/guardbee/mcp-db-gateway)](https://smithery.ai/servers/guardbee/mcp-db-gateway)

> Este es un resumen breve. La documentación completa (en inglés) está en [README.md](README.md).

Gateway MCP conforme a KVKK/GDPR entre LLM y bases de datos: enmascaramiento de datos personales, control de acceso por roles, límite de peticiones y registro de auditoría.

## Instalación

```bash
npm install -g @guardbee/mcp-db-gateway
```

## Herramientas MCP

`list_tables`, `describe_table`, `query_table`, `query_audit_log`, `gateway_status`, `insert_row`, `update_row`, `delete_row`

`insert_row`, `update_row` y `delete_row` solo están disponibles si la escritura está activada.

Los detalles de cada herramienta están en [README.md](README.md).

## Licencia

MIT — [GuardBee](https://guardbee.ai)

## Comentarios

¿Preguntas, ideas o un falso positivo? Abre un hilo en [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) o [una issue](https://github.com/GuardBee/guardbee-mcp/issues). Si GuardBee te resulta útil, una ⭐ en [el repositorio](https://github.com/GuardBee/guardbee-mcp) ayuda a que otros lo encuentren.
