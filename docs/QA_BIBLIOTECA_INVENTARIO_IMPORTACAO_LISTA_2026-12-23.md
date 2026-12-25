# QA — importação de lista no inventário da Biblioteca

**Data:** 23/12/2026  
**Escopo:** leitura em lote de códigos de exemplares no inventário local.  
**Ambiente:** aplicação e PostgreSQL Docker de QA; nenhum acesso remoto.

## Resultado

- TXT/CSV UTF-8, um código por linha, cabeçalho opcional `codigo`, até 2 MB e
  5000 códigos.
- Aspas CSV precisam estar balanceadas; delimitadores e aspas internas no
  valor do código são recusados.
- Validação no servidor de tamanho, quantidade, código e delimitadores.
- RPC autentica a permissão efetiva `pode_biblioteca`, bloqueia a sessão do
  inventário e delega cada código à operação transacional existente.
- Linhas repetidas no mesmo arquivo são contadas e ignoradas; códigos
  desconhecidos continuam registrados como extras. A situação do exemplar não
  é alterada.
- A UI apresenta totais e permite continuar usando leitura individual.

## Verificações executadas

- `npm test`: 80 arquivos e 803 testes aprovados.
- `npm run type-check`: aprovado.
- `npm run db:local:test-rls`: aprovado; confirma localização, extras, dedupe e
  negação para perfil Livraria.
- Build standalone local: compilação e 57 páginas estáticas aprovadas.
- `npm run qa:local:library-module`: 52 grupos aprovados, incluindo upload
  autenticado de CSV com cabeçalho, confirmação da linha extra no banco e
  remoção da fixture no encerramento.

## Limite do banco local

O banco QA principal tem histórico de migrations divergente do manifesto
reconstruído. `npx supabase migration up --local` tentou reaplicar
`biblioteca_limite_urls_assinadas`; esse banco não foi resetado. A migration
nova foi aplicada a ele com `psql` e validada pelo teste SQL.

Para verificar a cadeia limpa sem tocar no banco QA principal, foi criado um
projeto Supabase Docker temporário em `.local-geef/validation`, com portas
isoladas. O boot aplicou as 178 migrations, registrou a versão local
`20261220000257`, encontrou a RPC em lote e confirmou RLS no inventário. A
instância temporária foi parada após a checagem.

Assim, a migration nova isolada no banco QA e a sequência completa em banco
Docker vazio foram verificadas. O histórico divergente do banco QA principal
permanece uma pendência operacional separada. Nada foi aplicado ao Supabase
remoto.
