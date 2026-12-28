# @guardbee/mcp-rug-pull-detector

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | **🇪🇸 Español** | [🇩🇪 Deutsch](DE.md)

> Este es un resumen breve. La documentación completa (en inglés) está en [README.md](README.md).

Se conecta a otro servidor MCP (stdio o Streamable HTTP), guarda su tools/list como línea base y detecta 'rug pulls': una herramienta que cambia en silencio su descripción, esquema o anotaciones después de ser aprobada.

## Instalación

```bash
npx -y @guardbee/mcp-rug-pull-detector
```

Claude Desktop:

```json
{
  "mcpServers": {
    "rug-pull-detector": {
      "command": "npx",
      "args": [
        "-y",
        "@guardbee/mcp-rug-pull-detector"
      ]
    }
  }
}
```

Para que tu asistente pueda revisar servidores locales, indica tu archivo de configuración MCP en `GUARDBEE_RUG_PULL_CONFIG`:

```json
{
  "mcpServers": {
    "guardbee-rug-pull-detector": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-rug-pull-detector"],
      "env": { "GUARDBEE_RUG_PULL_CONFIG": "/path/to/claude_desktop_config.json" }
    }
  }
}
```

El asistente podrá iniciar los servidores de ese archivo y ningún otro comando. Sin este ajuste, las herramientas solo revisan servidores remotos. La URL de un servidor en tu equipo o en una red privada también debe estar en ese archivo. La línea de comandos de abajo no lo necesita.

## Herramientas MCP

`baseline_server`, `check_server`, `list_baselines`

Los detalles de cada herramienta están en [README.md](README.md).

## CLI

```bash
npx @guardbee/mcp-rug-pull-detector --help
```

## Licencia

MIT — [GuardBee](https://guardbee.ai)

## Comentarios

¿Preguntas, ideas o un falso positivo? Abre un hilo en [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) o [una issue](https://github.com/GuardBee/guardbee-mcp/issues). Si GuardBee te resulta útil, una ⭐ en [el repositorio](https://github.com/GuardBee/guardbee-mcp) ayuda a que otros lo encuentren.
