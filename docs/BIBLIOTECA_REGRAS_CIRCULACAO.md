# Regras de circulação da Biblioteca

## Escopo

As regras, exceções e datas de fechamento podem ser consultadas pelos perfis de
leitura. Alterações e lembretes exigem `pode_biblioteca_operar`; os controles
não são apresentados como editáveis para esses perfis.

A Biblioteca GEEF tem uma única configuração institucional. Os valores gerais
de prazo, renovações e limite simultâneo continuam como fallback. A equipe pode
criar exceções combinando tipo de associação, tipo de material e coleção.

Uma regra precisa selecionar pelo menos um desses três critérios. O sistema
escolhe a regra correspondente com mais critérios preenchidos. Empates são
resolvidos por associação, depois tipo de material e, por fim, coleção. Uma
combinação de associação + material + coleção prevalece sobre uma regra de
material isolada.

## Operação

1. Acesse **Biblioteca → Regras de empréstimo**.
2. Defina os padrões gerais e a exigência de associação da Biblioteca.
3. Em **Regras por associação e acervo**, escolha um ou mais critérios e
   informe prazo, renovações e limite simultâneo.
4. Edite os valores na lista ou remova uma exceção.
5. No novo empréstimo, deixe o prazo em branco para calcular pela regra efetiva
   e pelo calendário de fechamentos. Uma data informada precisa respeitar o
   máximo da regra.

Limite simultâneo zero significa sem teto. Zero renovações bloqueia renovações.
O calendário cadastrado prorroga datas de fechamento; fins de semana não são
presumidos.

## Integridade e segurança

As tabelas negam acesso direto a `anon` e `authenticated`. Leitura, resolução,
gravação e remoção passam por RPCs `SECURITY DEFINER` com `search_path`
restrito e verificação interna de acesso à Biblioteca. A Livraria não consegue
consultar nem resolver essas regras. Criação, edição e remoção deixam trilha de
auditoria.

O banco valida prazo e política efetiva mesmo que o cliente envie uma data. O
limite de empréstimos é conferido sob bloqueio da pessoa para serializar
operações concorrentes. A renovação aplica o máximo e o prazo da regra
correspondente.

## Validação local

A migration `20261223300000_biblioteca_regras_circulacao_por_escopo.sql` está
`prepared_local`; não foi aplicada ao Supabase remoto. Para reproduzir no Docker
local:

```powershell
npm run db:local:prepare
npm run db:local:reset
npm run db:local:import
npm run db:local:test-circulation-policy
npm run type-check
```

O teste cobre precedência, criação, renovação, limite simultâneo, auditoria CRUD
e isolamento RLS. Não aplique remotamente sem preflight pelo MCP isolado
`supabase-geef` e autorização operacional correspondente.
