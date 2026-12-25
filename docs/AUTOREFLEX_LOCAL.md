# Autoreflex Local com Ollama

## Objetivo

Manter o servidor de skills do GEEF rodando localmente em `http://127.0.0.1:8090`, com indexacao semantica via Ollama e um historico leve de erros/notes para consulta futura.

## Como subir

```bash
npm run autoreflex:start
```

O início roda em segundo plano, espera o health check e registra o PID em `.autoreflex/autoreflex-server.json`. O log fica em `.autoreflex/`. A parada confirma que o PID ainda pertence ao script do Autoreflex antes de encerrá-lo.

```bash
npm run autoreflex:status
npm run autoreflex:stop
```

`npm run autoreflex:serve` continua disponível para execução em primeiro plano e diagnóstico.

O comando `autoreflex:start` tenta iniciar o Ollama local quando necessário (`AUTOREFLEX_START_OLLAMA=1` por padrão neste modo gerenciado), usa `nomic-embed-text`, indexa `skills/`, `docs/` e os documentos configurados, e aguarda o serviço ficar pronto. `AUTOREFLEX_START_OLLAMA=0` desativa o início automático do Ollama.

## Início ao abrir o projeto

- VS Code: `.vscode/tasks.json` executa `npm run autoreflex:start` ao abrir a pasta do projeto. Autorize a tarefa automática na primeira abertura, se o VS Code perguntar.
- Codex/agente: `agents.md` orienta iniciar e conferir o Autoreflex no começo do trabalho neste checkout. O agente pode executar `npm run autoreflex:start`, `npm run autoreflex:status` e `npm run autoreflex:stop`.
- Ao parar o Autoreflex, o processo Ollama permanece ativo; outros aplicativos podem estar usando-o.

## Fluxo operacional

1. Abrir o projeto no VS Code ou iniciar uma tarefa do agente.
2. Conferir o serviço com `npm run autoreflex:status`.
3. Se estiver parado, executar `npm run autoreflex:start`.
4. Confirmar `http://127.0.0.1:8090/health` antes de depender do índice.

O modo gerenciado inicia Ollama automaticamente, mas o comando em primeiro plano `npm run autoreflex:serve` não o inicia por padrão. Para habilitá-lo nessa execução manual, use `$env:AUTOREFLEX_START_OLLAMA = "1"` no PowerShell antes de executar o comando.

## Endpoints

- `GET /health`
- `POST /agent/skills/search`
- `POST /agent/skills/get`
- `POST /agent/skills/index`
- `POST /agent/knowledge/record`

## Registro de erros e aprendizados

Use a API de notas para gravar um incidente, workaround ou decisao:

```bash
npm run autoreflex:note -- "titulo" "texto da nota"
```

O registro vai para `.autoreflex/notes/` e entra no indice automaticamente.

## Comandos uteis

```bash
npm run autoreflex:up
npm run autoreflex:start
npm run autoreflex:status
npm run autoreflex:stop
npm run autoreflex:health
npm run autoreflex:index
npm run skills:health
npm run skills:search "padrão admin"
```

## Variaveis de ambiente

- `AUTOREFLEX_PORT` - porta do servidor, padrao `8090`
- `AUTOREFLEX_HOST` - host de bind, padrao `127.0.0.1`
- `AUTOREFLEX_OLLAMA_URL` - API do Ollama, padrao `http://127.0.0.1:11434`
- `AUTOREFLEX_EMBED_MODEL` - modelo de embeddings, padrao `nomic-embed-text`
- `AUTOREFLEX_START_OLLAMA` - no modo `serve`, `1` inicia o Ollama e o padrão é desativado; no modo gerenciado, o padrão é ativado e pode ser desativado com `0`

## Observacoes

- O estado de indice fica em `.autoreflex/index.json`.
- A pasta `.autoreflex/` nao deve ser commitada.
- Se o Ollama nao estiver pronto e o auto-start estiver desativado, o serviço fica disponivel em fallback lexical.
- Se o Ollama estiver pronto mas o modelo nao estiver disponivel, o servidor tenta o fallback lexical e recompila o indice quando o embedding ficar acessivel.
