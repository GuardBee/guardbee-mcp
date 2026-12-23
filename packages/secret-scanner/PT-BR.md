# @guardbee/mcp-secret-scanner

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | **🇧🇷 Português** | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE)

Encontra chaves de API, senhas e chaves privadas esquecidas nos seus arquivos, no histórico do Git ou nos registros de chat que agentes de programação guardam no seu computador. Os valores são mascarados em todos os relatórios. Roda na sua máquina, sem conta nem chave de API.

## Instalação

**Claude Code**

```bash
claude mcp add guardbee-secret-scanner -- npx -y @guardbee/mcp-secret-scanner
```

**Claude Desktop, Cursor e outros clientes MCP**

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

**Sem um cliente MCP**

```bash
npx @guardbee/mcp-secret-scanner scan .
```

Requer Node.js 18 ou superior.

## Experimente

Pergunte ao seu assistente:

> Há algum segredo neste projeto, incluindo o histórico do Git?

Você recebe um relatório como este:

```
🔴 [CRITICAL] GitHub Personal Access Token
   File    : config.ts:1:23
   Match   : ghp_********************PZqZ
   Context : export const token = "ghp_********************PZqZ";
```

## Acesso e privacidade

| | |
|---|---|
| **Conecta-se a** | Nada, a menos que você execute a CLI com `--verify`. Essa opção envia cada chave encontrada ao próprio provedor dela, uma vez, para perguntar se ainda funciona. Um assistente não pode usá-la. |
| **Lê** | Os arquivos, pastas e repositórios Git que você indicar. `scan_agent_history` também lê os registros de chat do Claude Code, Codex, Gemini CLI e Continue na sua pasta pessoal, só quando você pede. |
| **Altera** | Nada, exceto o arquivo de referência quando você usa `--write-baseline` (ele guarda hashes, não segredos) e o hook do Git quando você executa `install-hook`. |
| **Envia à GuardBee** | Nada. Sem telemetria, sem conta. |
| **Na instalação** | Não executa scripts de instalação. |

Seu assistente vê o relatório mascarado: os quatro primeiros e os quatro últimos caracteres de um valor, nunca o valor inteiro.

## Ferramentas

| Ferramenta | Use para |
|---|---|
| `scan_text` | Verificar um texto que você colar |
| `scan_file` | Verificar um arquivo |
| `scan_directory` | Verificar uma pasta e tudo o que há nela |
| `scan_git` | Verificar as mudanças preparadas, ou todas as linhas já incluídas em commits |
| `scan_agent_history` | Verificar os registros de chat dos agentes de programação neste computador |
| `list_patterns` | Ver todos os tipos de segredo que ele conhece |

## O que ele encontra

78 tipos de segredo, incluindo:

| Tipo | Exemplos |
|---|---|
| Nuvem e hospedagem | AWS, Google, Azure, DigitalOcean, Cloudflare, Vercel, Heroku, Fly.io |
| IA | OpenAI, Anthropic, Hugging Face, Groq, OpenRouter, Perplexity, Replicate |
| Código e pacotes | GitHub, GitLab, npm, PyPI, Docker Hub |
| Pagamentos | Stripe, Square, Shopify, iyzico, PayTR |
| Mensagens | Slack, Discord, Telegram, Twilio, SendGrid, Netgsm, İleti Merkezi |
| Bancos de dados | Endereços de PostgreSQL, MySQL, MongoDB e Redis que contêm uma senha |
| Chaves e tokens | Chaves privadas (RSA, EC, OpenSSH, PGP), JWTs, Vault, 1Password |

Também informa valores de aparência aleatória guardados com um nome como `client_secret`, mesmo sem conhecer o provedor (`high_entropy_secret`). Valores de exemplo e referências como `${VAR}` são ignorados.

## Tarefas comuns

```bash
# Verificar cada commit a partir de agora: adiciona um hook pre-commit do Git a este repositório
npx @guardbee/mcp-secret-scanner install-hook
npx @guardbee/mcp-secret-scanner uninstall-hook

# Verificar só o que você está prestes a incluir no commit
npx @guardbee/mcp-secret-scanner scan --staged

# Verificar todos os commits: uma chave apagada continua no histórico
npx @guardbee/mcp-secret-scanner scan . --history
npx @guardbee/mcp-secret-scanner scan . --history=main..HEAD

# Aceitar os achados de hoje e depois informar só os novos
npx @guardbee/mcp-secret-scanner scan . --write-baseline=.guardbee-secrets-baseline.json
npx @guardbee/mcp-secret-scanner scan . --baseline=.guardbee-secrets-baseline.json

# Verificar os registros de chat dos agentes de programação
npx @guardbee/mcp-secret-scanner scan --agent-history

# Perguntar a cada provedor se a chave ainda funciona e falhar só com chaves ativas
npx @guardbee/mcp-secret-scanner scan . --verify --fail-on=live
```

`--verify` funciona com GitHub, GitLab, OpenAI, Anthropic, Slack, Stripe, Hugging Face, npm, SendGrid, Groq, OpenRouter e DigitalOcean.

Se o repositório já tem um hook pre-commit, por exemplo do Husky, `install-hook` não mexe nele e mostra a linha que você deve acrescentar.

**Encontrou uma chave real?** Revogue-a primeiro no provedor. Apagá-la do arquivo não basta se ela já entrou em um commit, foi enviada ou colada em um chat.

## Adicione seus próprios padrões

Escreva em um arquivo JSON os formatos que só a sua empresa usa e passe-o com `--rules=secret-rules.json`, ou indique-o em `guardbee.yml`:

```json
[
  { "id": "acme_token", "name": "Acme token", "pattern": "ACME-[0-9]{8}", "severity": "critical", "allowlist": ["ACME-0{8}"] }
]
```

`id` e `pattern` (uma expressão regular JavaScript) são obrigatórios. `severity` é `high` se você não a definir, `allowlist` guarda padrões a ignorar e `flags` aceita `i`, `m`, `s` ou `u`. Um erro no arquivo interrompe a verificação com uma mensagem de erro, então uma regra quebrada nunca parece um resultado limpo. Seus padrões funcionam na linha de comando, não nas ferramentas MCP.

## Use na CI

```yaml
name: secret-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # necessário para --history
      - run: npx -y @guardbee/mcp-secret-scanner scan . --history --fail-on=high
```

| Opção | Padrão | Efeito |
|---|---|---|
| `--fail-on=<level>` | `any` | Falha com achados desta gravidade ou acima: `critical`, `high`, `medium`, `low`. `any` falha com qualquer achado, `none` nunca falha |
| `--format=json`, `--format=sarif` | `text` | `json` para scripts, `sarif` para o code scanning do GitHub e outras ferramentas que leem SARIF |
| `--max-files=<n>` | `5000` | Para depois deste número de arquivos |
| `--no-entropy` | desligado | Pula a verificação de valores de aparência aleatória |
| `--rules=<file.json>` | nenhum | Procura também os seus próprios padrões |
| `--max-commits=<n>` | todos | Limita até onde `--history` volta |

Códigos de saída: `0` nada no limite ou acima, `1` algo encontrado, `2` argumentos inválidos ou um erro.

Você pode guardar os ajustes em `guardbee.yml`; as opções da linha de comando têm prioridade:

```yaml
secret-scanner:
  fail-on: high
  max-files: 5000
  rules: ./secret-rules.json # seus próprios padrões
  allowlist: # valores a ignorar
    - "EXAMPLE_KEY"
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Limitações

- Um segredo em formato desconhecido, guardado com um nome comum, pode passar despercebido.
- Arquivos com mais de 1 MB são ignorados, exceto `.jsonl`, `.ndjson`, `.ipynb` e `.log`, que são lidos linha por linha.
- Ele procura credenciais, não dados pessoais. Para documentos e dados pessoais, use o [document-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner).

## Ajuda e licença

Encontrou um resultado errado ou falta uma verificação? [Abra uma issue](https://github.com/GuardBee/guardbee-mcp/issues) ou pergunte em [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). Para relatar uma vulnerabilidade, veja [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). Para trabalhar no código, veja [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE) © GuardBee
