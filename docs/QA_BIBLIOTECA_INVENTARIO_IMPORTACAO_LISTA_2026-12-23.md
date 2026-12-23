# QA — importação de lista no inventário da Biblioteca

**Data:** 23/12/2026  
**Escopo:** leitura em lote de códigos de exemplares no inventário local.  
**Ambiente:** aplicação e PostgreSQL Docker de QA; nenhum acesso remoto.

## Resultado

- TXT/CSV UTF-8, um código por linha, até 2 MB e 5000 códigos.
- Validação no servidor de tamanho, quantidade, código e delimitadores.
- RPC autentica a permissão efetiva `pode_biblioteca`, bloqueia a sessão do
  inventário e delega cada código à operação transacional existente.
- Linhas repetidas no mesmo arquivo são contadas e ignoradas; códigos
  desconhecidos continuam registrados como extras. A situação do exemplar não
  é alterada.
- A UI apresenta totais e permite continuar usando leitura individual.

## Verificações executadas

- `npm test`: 79 arquivos e 798 testes aprovados.
- `npm run type-check`: aprovado.
- `npm run db:local:test-rls`: aprovado; confirma localização, extras, dedupe e
  negação para perfil Livraria.
- Build standalone local: compilação e 57 páginas estáticas aprovadas.
- `npm run qa:local:library-module`: 52 grupos aprovados, incluindo upload
  autenticado e confirmação da linha extra no banco; a fixture foi removida no
  encerramento.

## Limite do banco local

`npm run db:local:prepare` concluiu, mas `npx supabase migration up --local`
tentou reaplicar migrations antigas e parou porque
`biblioteca_limite_urls_assinadas` já existia. O banco Docker local tem
histórico de migrations divergente do manifesto reconstruído, portanto não foi
resetado. A migration nova foi aplicada diretamente ao Docker local com `psql`
e validada pelo teste SQL. Isso prova a execução da migration e do fluxo nessa
base local; a aplicação ainda precisa ser confirmada em uma reconstrução limpa
quando o histórico local for reconciliado. Nada foi aplicado ao Supabase remoto.
