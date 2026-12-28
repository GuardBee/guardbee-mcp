# @guardbee/mcp-rug-pull-detector

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | **🇧🇷 Português** | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

> Este é um resumo curto. A documentação completa (em inglês) está em [README.md](README.md).

Conecta-se a outro servidor MCP (stdio ou Streamable HTTP), grava o tools/list como linha de base e detecta 'rug pulls' — uma ferramenta que muda descrição, esquema ou anotações em silêncio depois de aprovada.

## Instalação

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

Para que seu assistente possa verificar servidores locais, informe seu arquivo de configuração MCP em `GUARDBEE_RUG_PULL_CONFIG`:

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

O assistente poderá iniciar os servidores desse arquivo e nenhum outro comando. Sem essa configuração, as ferramentas verificam apenas servidores remotos. A URL de um servidor na sua máquina ou em uma rede privada também precisa estar nesse arquivo. A linha de comando abaixo não precisa dela.

## Ferramentas MCP

`baseline_server`, `check_server`, `list_baselines`

Os detalhes de cada ferramenta estão em [README.md](README.md).

## CLI

```bash
npx @guardbee/mcp-rug-pull-detector --help
```

## Licença

MIT — [GuardBee](https://guardbee.ai)

## Feedback

Dúvidas, ideias ou um falso positivo? Abra um tópico no [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) ou [uma issue](https://github.com/GuardBee/guardbee-mcp/issues). Se o GuardBee for útil para você, uma ⭐ no [repositório](https://github.com/GuardBee/guardbee-mcp) ajuda outras pessoas a encontrá-lo.
