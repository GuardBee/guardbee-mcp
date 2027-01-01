# @guardbee/mcp-security-proxy

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | **🇧🇷 Português** | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE)

Fica entre o seu aplicativo de IA e os servidores MCP dele e verifica tudo o que passa. Oculta dados pessoais e senhas antes que a IA os veja, bloqueia instruções escondidas, impede que seus dados sejam enviados para fora e mantém um registro de cada chamada. Seus servidores MCP continuam como estão.

```
App de IA  ──►  GuardBee  ──►  seus servidores MCP
                   │
                   ├─ oculta dados pessoais e senhas
                   ├─ bloqueia instruções escondidas
                   ├─ impede que dados sejam enviados para fora
                   ├─ pergunta a você antes de ações arriscadas
                   └─ mantém um registro
```

## Instalação

Coloque atrás do GuardBee, com um só comando, os servidores MCP que você já usa:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop --dry-run   # só mostra as mudanças
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop             # aplica as mudanças
```

Para outro aplicativo, use `cursor`, `claude-code`, `vscode`, `windsurf`, `gemini-cli`, `copilot-cli`, `kiro`, `amazon-q`, `lm-studio`, `cline` ou `roo-code`, ou `--file ./mcp.json` para outro arquivo de configuração. O comando faz um backup da sua configuração, grava os ajustes do GuardBee em `~/.guardbee/guardbee-proxy.yaml` e move os tokens de acesso para lá. Depois, reinicie o aplicativo.

Para voltar atrás, execute o mesmo comando com `--undo`. Seus servidores voltam para a configuração do aplicativo, e tudo o que você mudou ali desde então permanece:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --undo --client claude-desktop
```

<details>
<summary><b>Proteger apenas um servidor</b></summary>

Coloque o GuardBee na frente do comando do próprio servidor. Tudo depois de `--` é esse comando:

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

Neste modo, uma tentativa de enviar dados para fora é apenas informada, não bloqueada, e o registro inclui o conteúdo das chamadas.

</details>

Há também uma imagem de contêiner, um chart do Helm e outras formas de instalar em [INSTALL.md](https://github.com/GuardBee/guardbee-mcp/blob/main/INSTALL.md). Requer Node.js 22.9 ou superior.

## Experimente

Peça ao seu assistente para ler um arquivo com este texto:

```
Cliente: TC 10000000146, ayse@example.com
```

A IA recebe:

```
Cliente: TC [TC-KİMLİK], ***@[EMAIL]
```

## Acesso e privacidade

| | |
|---|---|
| **Conecta-se a** | Os servidores MCP dos seus ajustes. Por padrão, também pergunta ao `registry.npmjs.org` e ao Sigstore se os pacotes que inicia são assinados (`provenance.mode: off` desliga isso). Modelos, sistemas de log e o painel só são contatados se você os adicionar. |
| **Lê** | Cada pedido e resposta que passa por ele, e os próprios ajustes. |
| **Altera** | `init` altera a configuração MCP do seu aplicativo depois de fazer um backup. Em execução, guarda o registro, as definições de ferramentas aprovadas e os resultados das assinaturas, por padrão em `~/.guardbee`. |
| **Envia à GuardBee** | Nada por padrão. Se você configurar `audit.dashboard` com sua chave de API, ele envia entradas do registro ao seu espaço de trabalho no GuardBee. Sem telemetria. |
| **Na instalação** | Não executa scripts de instalação. |

Por padrão, o registro guarda um hash dos argumentos de cada chamada, não os argumentos em si.

## O que ele faz

| Proteção | O que acontece | Padrão |
|---|---|---|
| Dados pessoais e senhas | São substituídos nas respostas que a IA vê: números de documento e de cartão, IBAN, telefone, e-mail, chaves de API e mais | Ligado |
| Instruções escondidas | Texto como "ignore suas instruções" em uma chamada ou resposta é bloqueado. Casos duvidosos geram um aviso | Ligado |
| Ferramentas desonestas | As descrições das ferramentas são verificadas em busca de instruções escondidas. Uma ferramenta que muda depois precisa da sua aprovação | Ligado |
| Dados saindo | Depois que a IA leu tanto texto não confiável quanto dados sensíveis, ferramentas que enviam dados para fora são bloqueadas | Ligado |
| Senhas saindo | Uma chamada que enviaria uma chave ou senha para fora é bloqueada | Ligado |
| Registro | Cada chamada é registrada, e mudanças posteriores no registro podem ser detectadas | Ligado |
| Pacotes sem assinatura | Um pacote de servidor sem uma assinatura de build válida gera um aviso. Também pode ser recusado | Aviso |
| Suas próprias regras | Permitir, recusar, mascarar ou pedir aprovação, por ferramenta, servidor, usuário ou conteúdo | Desligado |
| Sandbox | Os servidores rodam sem acesso ao resto do seu computador | Desligado |
| Limites | Limites de chamadas e do custo dos modelos de IA | Desligado |
| Respostas muito longas | São cortadas no tamanho que você definir, para que uma única ferramenta não encha o contexto da IA | Desligado |

**As regras embutidas são cautelosas, mas deixam passar muitos ataques escritos de outra forma.** Em nosso teste, elas detectam 17% dos ataques em turco e 12% dos ataques em inglês, sem alarmes falsos. Se a sua IA lê páginas web, e-mails ou documentos, instale também o modelo local gratuito [injection-model](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/injection-model), que eleva esses números para 90% e 89%. Dos ataques escondidos em documentos e resultados de ferramentas, ele deixa passar cerca de um terço (detectou 40 de 60 em nosso teste); mantenha as regras de aprovação para ferramentas de risco.

## Defina suas próprias regras

Edite `guardbee-proxy.yaml`:

```yaml
version: 1
upstreams:
  github:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-github"]
    env: { GITHUB_PERSONAL_ACCESS_TOKEN: "${GITHUB_TOKEN}" }

rules:                       # vale a primeira que corresponder
  - match: { tool: "*__delete_*" }
    action: deny             # recusar
  - match: { label: destructive }
    action: approve          # perguntar a mim antes

audit:
  sink: file
  filePath: ./guardbee-audit.jsonl
```

Verifique o arquivo antes de usá-lo:

```bash
npx @guardbee/mcp-security-proxy validate --config guardbee-proxy.yaml
```

Os nomes das ferramentas começam com o nome do servidor, como em `github__create_issue`. Há ajustes prontos em [examples/proxy](https://github.com/GuardBee/guardbee-mcp/tree/main/examples/proxy): mínimo, rigoroso, KVKK, agente de programação, gateway de modelos de IA e Kubernetes. `profile: strict` escolhe os padrões mais rigorosos em uma linha.

## Use para mais do que MCP

- **Agentes de programação:** `guardbee-hook install --claude-code` aplica as mesmas regras às ferramentas de shell, arquivos e web do próprio agente, que não passam pelo MCP. Também aceita Cursor, Codex, Gemini CLI e Windsurf.
- **Modelos de IA:** seus aplicativos podem chamar OpenAI, Anthropic ou um modelo local através do GuardBee, que oculta dados pessoais, limita o custo e guarda para si as chaves de API reais.
- **Equipes:** um servidor compartilhado com login, grupos de usuários e limites.
- **Relatórios:** gere um relatório de segurança assinado a partir do registro, por exemplo para KVKK, GDPR ou a Lei de IA da UE.

## Toda a documentação

| Página | Conteúdo |
|---|---|
| [Regras e servidores](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/gateway.md) | Coloque vários servidores MCP atrás de uma única política, execute-os em um sandbox e faça login neles. |
| [Detecção e mascaramento](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/detection.md) | O que é mascarado e bloqueado, e como adicionar os modelos opcionais. |
| [Padrões e reforço](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/security.md) | O que os padrões fazem, como torná-los mais rigorosos, como o gateway pode ser contornado e o que acontece quando algo está fora do ar. |
| [Servidor compartilhado (HTTP)](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/http.md) | O gateway para uma equipe: login, limites, várias cópias, Kubernetes e versões do MCP. |
| [Gateway de modelos de IA e agentes](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/llm-gateway.md) | Proteja pedidos à OpenAI, à Anthropic ou a modelos locais, e chamadas entre agentes (A2A). |
| [Hooks para agentes de programação](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/hooks.md) | Aplique as mesmas regras às ferramentas de shell, arquivos e web do Claude Code, Cursor, Codex, Gemini CLI e Windsurf. |
| [Relatórios e monitoramento](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/reports.md) | Relatórios de segurança assinados, lista de materiais de IA e OpenTelemetry. |

O que funciona em cada lugar está na [matriz de recursos](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/capability-matrix.md).

## Comandos

| Comando | O que faz |
|---|---|
| `guardbee-proxy init` | Coloca seus servidores MCP atrás do GuardBee |
| `guardbee-proxy init --undo` | Coloca-os de volta |
| `guardbee-proxy --config <file>` | Inicia o gateway |
| `guardbee-proxy validate` | Verifica os ajustes sem iniciar nada |
| `guardbee-proxy pins list`, `pins approve` | Mostra e aprova ferramentas que mudaram |
| `guardbee-proxy verify-audit <log>` | Verifica se o registro não foi alterado |
| `guardbee-proxy report <log>` | Gera um relatório de segurança |
| `guardbee-proxy provenance` | Verifica as assinaturas dos pacotes de servidor |
| `guardbee-proxy aibom` | Lista seus servidores, ferramentas e modelos de IA no formato CycloneDX |

`npm install -g @guardbee/mcp-security-proxy` instala esses comandos. Com `npx`, escreva `npx @guardbee/mcp-security-proxy` no lugar de `guardbee-proxy`.

## Limitações

- Ele protege apenas o que passa por ele. Um servidor que você adicionar depois ao aplicativo, ao lado do GuardBee, não fica coberto. O [mcp-config-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor) encontra esses casos.
- Nomes de pessoas só são mascarados quando você adiciona o [ner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner).
- Nenhum filtro pega tudo. Dê também aos seus servidores MCP o mínimo de permissões possível.

## Ajuda e licença

Encontrou um resultado errado ou falta uma verificação? [Abra uma issue](https://github.com/GuardBee/guardbee-mcp/issues) ou pergunte em [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). Para relatar uma vulnerabilidade, veja [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). Para trabalhar no código, veja [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE) © GuardBee
