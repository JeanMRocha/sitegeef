# Ciclo de vida do Autoreflex GEEF

## Objetivo

Iniciar, verificar e parar o servidor local de skills sem duplicar instâncias nem encerrar processos que não pertencem ao Autoreflex.

## Quando usar

- Ao abrir o projeto no VS Code, a tarefa de pasta inicia o Autoreflex.
- Ao começar uma tarefa do agente neste checkout, iniciar e conferir o serviço antes de buscar skills.
- Quando a pessoa pedir para parar o serviço, usar o comando de parada gerenciado.

## Comandos

```powershell
npm run autoreflex:start
npm run autoreflex:status
npm run autoreflex:stop
```

`start` é idempotente. Ele inicia o Ollama local com `AUTOREFLEX_START_OLLAMA=1` se necessário, inicia o Autoreflex em segundo plano, aguarda o health check e grava o PID em `.autoreflex/autoreflex-server.json`. Logs são gravados em `.autoreflex/autoreflex-server.log` e `.autoreflex/autoreflex-server.error.log`.

`stop` só encerra um processo cuja linha de comando foi conferida contra o script e o checkout registrados. Se o serviço estiver ativo mas não foi iniciado pelo gerenciador, ele informa isso e não o encerra. A parada do Autoreflex não para o Ollama.

## Abertura do projeto

- VS Code executa `npm run autoreflex:start` via `.vscode/tasks.json` em `folderOpen`.
- O agente executa `npm run autoreflex:start` no começo do trabalho no checkout; em seguida usa `npm run autoreflex:status`.
- Codex não oferece um hook universal de shell apenas por abrir uma pasta; a instrução do projeto faz o agente iniciar o serviço na primeira tarefa.

## Health e fallback

O endpoint é `http://127.0.0.1:8090/health`. `backend=ollama` e `modelReady=true` confirmam busca semântica. `backend=fallback` continua disponível, mas usa busca lexical. A execução manual em primeiro plano permanece disponível em `npm run autoreflex:serve` e só inicia Ollama quando `AUTOREFLEX_START_OLLAMA=1` for definido.

## Segurança operacional

- Não encerrar `node.exe` pelo nome nem matar processos pela porta sem validar identidade.
- Não remover manualmente o arquivo PID enquanto o processo registrado ainda estiver ativo.
- `.autoreflex/` contém estado local e logs e não deve ser commitada.
