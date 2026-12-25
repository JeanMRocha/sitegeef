# Protocolo MCP Supabase — módulo Biblioteca GEEF

## Objetivo

Definir uma conexão Supabase isolada para o ambiente de desenvolvimento do
módulo Biblioteca, sem reutilizar a sessão OAuth de `supabase-geef`. O alias é
limitado ao projeto GEEF e habilita ferramentas de banco com leitura e escrita,
além de documentação. Escritas só acontecem para uma migration versionada que
tenha passado pelos gates e tenha autorização para a mudança concreta.

## Identidade do alvo

- Organização informada: `zjlxfognofktarzavlav`
- Project ref confirmado: `nycgpokqlmrfzegjlrwa`
- Projeto indicado: o mesmo projeto Supabase já usado pelo GEEF
- Alias MCP proposto: `supabase-geef-biblioteca`
- Servidor: `https://mcp.supabase.com/mcp`
- Uso: leitura de schema/migrations e aplicação controlada de migrations
- Autenticação: OAuth do membro autorizado da organização

O link de projeto enviado depois confirmou o ref acima. Embora o alvo seja o
mesmo projeto do GEEF, o alias está instalado no perfil Codex separado
`geef-biblioteca` para isolar a configuração e a sessão OAuth do perfil
principal.

## Isolamento

- Manter `supabase-geef` apontado exclusivamente para
  `nycgpokqlmrfzegjlrwa`.
- O alias `supabase-geef-biblioteca` fica limitado ao `project_ref` confirmado.
- Selecionar somente o projeto de destino na tela de consentimento OAuth, se
  essa opção estiver disponível; não conceder acesso a todos os projetos.
- Não copiar tokens, credenciais, `auth.json`, cookies ou histórico entre
  perfis, servidores ou contas.
- Não salvar tokens, chaves de API, senhas ou connection strings neste
  checkout, em `.mcp.json`, documentação ou logs.

## Configuração prevista

Registrar o servidor no arquivo `geef-biblioteca.config.toml` dentro de
`CODEX_HOME`. O alias não deve estar no `config.toml` base nem no `.mcp.json`
do checkout. O `codex mcp add` grava a entrada global mesmo quando chamado com
`--profile`, então a configuração isolada é feita diretamente no arquivo do
perfil:

```powershell
$ProfileConfig = Join-Path $env:CODEX_HOME 'geef-biblioteca.config.toml'
@'
[mcp_servers.supabase-geef-biblioteca]
url = "https://mcp.supabase.com/mcp?project_ref=nycgpokqlmrfzegjlrwa&features=database,docs"
'@ | Set-Content -LiteralPath $ProfileConfig -Encoding utf8
codex --profile geef-biblioteca mcp login supabase-geef-biblioteca
```

Na tela OAuth, selecionar somente `nycgpokqlmrfzegjlrwa`. A URL não contém
`read_only=true`, e o grupo `database` permite as ferramentas de leitura e
migration. Não adicionar este alias ao `.mcp.json` do GEEF.

## Preflight de configuração

Executar no mesmo perfil Codex que será usado para as chamadas:

```powershell
codex --profile geef-biblioteca mcp list
codex --profile geef-biblioteca mcp get supabase-geef-biblioteca
```

Confirmar todos os itens:

1. O alias está `enabled` e usa OAuth.
2. A URL contém o `project_ref` confirmado, não contém `read_only=true` e limita
   as ferramentas a `database,docs`.
3. O alias `supabase-geef` permanece inalterado e aponta para o projeto GEEF
   principal.
4. `codex mcp get supabase-geef-biblioteca` no perfil padrão retorna que o
   alias não existe; o perfil `geef-biblioteca` o encontra.
5. Nenhum token ou segredo aparece em argumentos persistidos, saída ou arquivos
   do repositório.

Esses comandos validam configuração, mas **não provam acesso remoto**.

## Verificação operacional na sessão MCP

Depois de autenticar por OAuth, abrir uma sessão Codex nova para carregar as
ferramentas do servidor. Nesta sessão:

1. Confirmar que as ferramentas do alias `supabase-geef-biblioteca` foram
   carregadas.
2. Conferir o `project_ref` da URL efetiva do alias.
3. Chamar a ferramenta nativa `list_migrations` e confirmar que a leitura
   completa no alias esperado.
4. Consultar metadados de schema depois de confirmar o alias e o project ref.
5. Registrar data, alias, ref confirmado, chamadas realizadas e resultado, sem
   registrar credenciais.

Considerar a conexão operacional para leitura depois que o alias estiver
autenticado, o project ref estiver correto e uma chamada nativa de leitura
completar na sessão de uso. A saída de
`codex mcp list`, OAuth persistente e configuração local, isoladamente, não
comprovam operação.

## Gates de parada

Parar sem executar consultas de domínio ou escritas se:

- a URL configurada deixar de apontar para `nycgpokqlmrfzegjlrwa`;
- o nome/ref retornado não corresponder ao alvo;
- as ferramentas MCP não estiverem carregadas nesta sessão;
- OAuth falhar ou retornar escopo insuficiente;
- o alias aparecer no perfil padrão ou apontar para outro projeto.

Não usar `supabase-geef`, outro MCP Supabase, Management API, CLI linkada ou
conexão direta como fallback para contornar qualquer gate. Recuperar a
autenticação no perfil separado e repetir o preflight numa sessão nova.

## Evolução para escrita

O perfil tem autorização OAuth `database:write`, mas nenhuma escrita remota foi
executada para testar essa permissão. Antes de cada escrita concreta:

1. atualizar o `project_ref` confirmado e a política de acesso neste documento;
2. manter a concessão OAuth limitada ao projeto e ao papel do usuário;
3. preparar migrations versionadas e gates próprios do novo projeto;
4. validar em banco local com fixtures sintéticas;
5. revisar RLS e testar permissões positivas e negativas;
6. usar somente a ferramenta de migration correspondente e sem credenciais
   service role no MCP.

## Estado

Protocolo documentado para `nycgpokqlmrfzegjlrwa`. Em 2026-12-21, o perfil
separado `geef-biblioteca` autenticou o alias `supabase-geef-biblioteca`; o
perfil padrão não contém esse alias. A chamada nativa `list_migrations` foi
concluída duas vezes no alias separado e retornou 21 migrações; a mais recente
é `20260810022433_historico_aplicadores_passe`. A conexão solicita OAuth
`database:read` e `database:write`; nenhuma escrita foi executada.
