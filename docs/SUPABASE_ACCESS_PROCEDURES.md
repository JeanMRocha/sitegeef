# Procedimentos de acesso ao Supabase GEEF

Projeto esperado: `nycgpokqlmrfzegjlrwa`
Servidor MCP canônico: `supabase-geef`

## O que cada prova confirma

- `npm run mcp:supabase:gate` valida configuração local, estado reportado pelo Codex, autenticação da Supabase CLI, vínculo local e nomes de variáveis. Não prova que esta conversa carregou ferramentas MCP nem que uma leitura ao banco funcionou.
- `npx supabase projects list` prova acesso da CLI à API de gerenciamento e que o projeto aparece para a conta autenticada. Não prova acesso ao banco/Data API.
- Uma chamada MCP de leitura no Codex recém-aberto prova acesso operacional pelo MCP e deve confirmar o project ref esperado.
- Uma chamada Data API só deve ser considerada aprovada depois de usar uma sessão de usuário autorizada e verificar uma leitura compatível com RLS. A chave service role não é um substituto para essa prova.

## Caminho recomendado: MCP OAuth

Execute na raiz `C:\Projetos\site-geef`:

```powershell
npm run mcp:supabase:gate
npm run mcp:supabase:login
```

Conclua o OAuth no navegador com a conta autorizada para o projeto GEEF. Após o login, confira se as ferramentas foram carregadas nesta sessão; se não aparecerem, feche e reabra o Codex na mesma raiz.

Na nova sessão:

```powershell
npm run mcp:supabase:gate
```

Critérios locais: o servidor `supabase-geef` está `enabled`, a linha dele mostra `OAuth`, o URL aponta ao project ref GEEF e o gate termina sem erros. Em seguida, faça via ferramenta MCP uma leitura sem mutação que confirme o project ref e liste metadados de tabelas ou migrations. Registre o resultado sem copiar dados pessoais ou credenciais. Se a ferramenta não estiver visível, a leitura falhar ou o ref não coincidir, pare: não troque de servidor nem tente contornar com outra conta.

`npm run mcp:supabase:gate:strict` também transforma avisos locais de variáveis de runtime em bloqueios; use-o quando validar a configuração completa do app. Ele não substitui a leitura MCP real.

## Alternativa: API de gerenciamento pela Supabase CLI

A CLI autenticada usa a API de gerenciamento da Supabase. Para uma prova somente de metadados:

```powershell
npx supabase projects list
```

Confirme que a lista contém o ref `nycgpokqlmrfzegjlrwa`. Não use a CLI como prova de leitura SQL nem aplique migrations durante o diagnóstico. A credencial da CLI fica no armazenamento local do usuário; não copie tokens para `.env`, argumentos, logs ou Git.

Se a necessidade for consultar dados ou schema remoto e o MCP não estiver disponível, interrompa e peça autorização explícita para escolher uma operação de API e seu escopo. A API de gerenciamento, a Data API com RLS e o acesso administrativo com service role têm permissões diferentes; não são intercambiáveis.

## Verificação local do ambiente

Os gates leem nomes de variáveis e validam o host do URL sem imprimir valores:

```powershell
npm run mcp:supabase:gate
npm run mcp:supabase:gate:strict
```

Arquivos `.env`, `.env.local` e `.env.supabase` devem permanecer ignorados pelo Git. URLs presentes devem apontar para `https://nycgpokqlmrfzegjlrwa.supabase.co`. Nunca cole o conteúdo desses arquivos em logs ou conversas.

No diagnóstico de 2026-12-09, `.env` e `.env.supabase` continham variáveis de service role; `.env` também continha URL e chave pública do projeto GEEF. O gate confirmou que esses arquivos são ignorados e não rastreados. A presença local não valida a credencial nem prova acesso. O handoff registra necessidade de rotação da service role por exposição histórica; confirme a rotação no Dashboard e atualize apenas o secret manager/ambiente aprovado antes de usar essa credencial. Não testar Data API com essa chave enquanto a rotação estiver pendente.

## Critérios de conclusão

| Camada | Prova necessária | Situação em 2026-12-09 |
|---|---|---|
| Configuração do projeto | `.mcp.json` usa `supabase-geef` e project ref GEEF | Aprovada |
| CLI/API de gerenciamento | `npx supabase projects list` lista o ref GEEF | Aprovada pelo gate local |
| OAuth MCP | Linha específica do servidor mostra `enabled / OAuth` | Aprovada; login concluído nesta sessão |
| Ferramentas na conversa | Ferramentas MCP Supabase visíveis após o login | Aprovada; ferramentas `supabase-geef` carregadas |
| Leitura remota via MCP | API URL confirma o ref e listagem de tabelas públicas retorna | Aprovada; leitura sem mutação, ref GEEF confirmado |
| Data API/RLS | Leitura com usuário autorizado e policy verificada | Pendente; não usar service role como teste |
| Service role local | Rotação e atualização de segredo confirmadas | Pendente; valores não foram exibidos |

O MCP está funcional para leituras nesta sessão. O gate estrito terminou com 0 erros e 0 avisos. Isso não aprova escrita, Data API/RLS, nem o uso da service role local.
