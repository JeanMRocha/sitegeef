# MCP Supabase GEEF

> Runbook completo para a próxima sessão: `docs/SUPABASE_MCP_ACTIVATION_HANDOFF.md`.

Guia rapido para manter e recuperar o MCP do Supabase deste projeto.

## Objetivo

Garantir que o proximo agente consiga localizar, validar e reativar o MCP `supabase-geef` sem misturar com outras contas ou projetos.

## Configuracao esperada

Arquivo local do projeto:

```json
{
  "mcpServers": {
    "supabase-geef": {
      "url": "https://mcp.supabase.com/mcp?project_ref=nycgpokqlmrfzegjlrwa"
    }
  }
}
```

Estado atual no Codex:

- `codex mcp list` mostra `supabase-geef` como `enabled` com `Auth: OAuth`
- `codex mcp get supabase-geef` aponta para `https://mcp.supabase.com/mcp?project_ref=nycgpokqlmrfzegjlrwa`
- a sessao foi reautenticada com `codex mcp login supabase-geef`

Arquivo local do Codex:

```json
{
  "enableAllProjectMcpServers": true,
  "enabledMcpjsonServers": ["supabase-geef"]
}
```

Arquivo local do projeto:

- `.mcp.json` deve conter o servidor `supabase-geef`
- `.claude/settings.json` deve permitir o servidor `supabase-geef`

## Como validar

1. Rodar `codex mcp list`.
2. Confirmar que existe uma entrada `supabase-geef`.
3. Confirmar que o status esta `enabled` e que a autenticacao esta por OAuth.
4. Se necessario, testar leitura do servidor via MCP.

## Quando o MCP nao basta

Se o servidor MCP estiver habilitado, mas a sessão não expuser uma ferramenta de escrita, pare e confirme se a tarefa realmente exige mutação. A Management API é fallback explícito, nunca automático:

1. Reautentique o MCP com `codex mcp login supabase-geef`.
2. Exporte `SUPABASE_ACCESS_TOKEN` a partir do token de acesso do projeto.
3. Use a CLI em workdir temporario ou a API `POST /v1/projects/{ref}/database/migrations` para aplicar schema.
4. Use `POST /v1/projects/{ref}/database/query` para leitura/diagnóstico pontual quando a rota direta do banco falhar.

Esse fluxo foi o que funcionou quando o `db.nycgpokqlmrfzegjlrwa.supabase.co` nao respondeu por acesso direto neste ambiente.

## Sintoma de problema

Quando a entrada aparece no `codex mcp list`, mas a leitura falha com algo como:

- `OAuth token refresh failed`
- `Failed to parse server response`

isso normalmente indica problema de autenticacao da sessao MCP, nao erro de URL do projeto.

## Recuperacao

1. Reabrir a autenticacao do MCP Supabase no Codex.
2. Refazer o login/OAuth para `supabase-geef`.
3. Confirmar de novo com `codex mcp list`.
4. Tentar acessar recursos do servidor outra vez.

Comando direto para reativar a sessao:

```bash
codex mcp login supabase-geef
```

## Regras

- Nao trocar `supabase-geef` por um MCP generico.
- Nao misturar este projeto com outras contas Supabase.
- Se a sessao do MCP quebrar, tratar primeiro como problema de auth antes de alterar o repo.

## Verificação desta sessão Codex (23/12/2026)

`codex mcp list` e `codex mcp get supabase-geef` confirmaram a entrada habilitada,
OAuth configurado e URL vinculada ao projeto GEEF `nycgpokqlmrfzegjlrwa`.
Esses comandos confirmam a configuração local do CLI, mas não provam chamada
viva ao banco.

Na revalidação seguinte, `codex exec --profile geef-biblioteca --ephemeral`
tentou carregar o MCP e registrar uma única chamada read-only `list_migrations`.
O servidor não foi carregado: o refresh OAuth falhou com `Failed to parse
server response`, e o agente confirmou que não fez chamada ao banco. Em
seguida, `codex mcp login supabase-geef` iniciou um fluxo OAuth restrito ao
project ref indicado e aguarda a conclusão da autenticação no navegador. Até
esta versão da verificação, não houve leitura nem escrita remota. Não compartilhar
nem registrar a URL OAuth temporária; após concluir o login, abrir uma sessão
Codex nova e repetir a leitura mínima antes de qualquer operação remota.

## Token no GitHub Actions (outro agente / CI)

Para um agente ou workflow editar o banco sem depender da sessão MCP local,
o repositório guarda um token de acesso pessoal do Supabase como secret do
GitHub Actions:

- Secret: `SUPABASE_ACCESS_TOKEN` (Settings → Secrets and variables →
  Actions, neste repositório).
- Projeto: `nycgpokqlmrfzegjlrwa` (não é segredo; pode ir como variável
  `SUPABASE_PROJECT_REF` ou direto no workflow).
- O valor nunca aparece no código, em log, em PR ou em chat. Quem cadastra
  ou troca o valor é o dono da conta, colando direto na tela do GitHub.
- Usar um token próprio para o GitHub (nome sugerido no Supabase:
  `github-actions-sitegeef`), separado do token de qualquer agente local,
  para poder revogar um sem derrubar o outro. Token de acesso pessoal é da
  conta: tratar como credencial ampla e restringir o uso ao projeto acima.
- Validade registrada do token atual: até julho de 2027. Renovar antes do
  vencimento: gerar token novo no Supabase (Account → Access Tokens),
  atualizar o secret no GitHub, validar com uma leitura e só então revogar
  o antigo.

Uso em workflow (exemplo; o secret só existe dentro do Actions, nenhum
agente local lê o valor de volta):

```yaml
env:
  SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
  SUPABASE_PROJECT_REF: nycgpokqlmrfzegjlrwa
steps:
  - name: Validar acesso (somente leitura)
    run: |
      curl -fsS -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
        "https://api.supabase.com/v1/projects/$SUPABASE_PROJECT_REF" \
        -o /dev/null && echo "acesso ok"
```

Regras para quem usar:

- Leitura de conferência é livre; escrita e migration só com aprovação
  explícita do Jean para aquela operação, seguindo o manifesto de
  migrations e o gate do repositório.
- Nunca imprimir o token (`echo`, `set -x` com o valor, artefato, log).
- Se o secret faltar ou expirar, parar e avisar o Jean; não criar token
  novo por conta própria nem reaproveitar token de outro projeto.
