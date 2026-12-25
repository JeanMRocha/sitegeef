# QA de revisão bibliográfica MARC na Biblioteca GEEF

## Objetivo

Validar o fluxo autenticado de prévia de arquivo MARC sem persistir uma obra e
confirmar que o formulário de revisão recebe os campos mapeados.

## Quando usar

- Alterações na rota `/api/admin/biblioteca/catalogo/importar-marc`.
- Alterações em `ArquivoCatalogacaoUpload` ou no formulário de nova obra.
- Alterações no parser MARCXML/ISO 2709 que possam alterar o mapeamento.

## Fluxo automatizado

1. Iniciar/verificar o GEEF local e o Supabase Docker com as contas de QA.
2. Autenticar com a fixture de operador da Biblioteca.
3. Enviar um MARCXML sintético pequeno pelo input de arquivo.
4. Esperar a hidratação do formulário cliente antes de interagir.
5. Confirmar título, autor e link de revisão da prévia.
6. Abrir `/admin/biblioteca/nova-obra` pelo link e verificar título, autor,
   ISBN, editora e ano preenchidos.
7. Não submeter a criação. Assim, o teste não cria obra nem interfere no
   catálogo local.

O cenário está em `scripts/qa-biblioteca-module-smoke.mjs` dentro do grupo
`/admin/biblioteca/catalogo-remoto`. Para rodá-lo com a suíte de smoke:

```powershell
$env:GEEF_LOCAL_QA_PORT = '3500'
npm run qa:local:library-module
```

## Limites

- A fixture MARCXML é local; esse cenário não consulta Library of Congress,
  servidores SLiMS P2P nem Z39.50.
- Os testes unitários separados cobrem parsing MARCXML/MARC21, MARC-8, ISO 2709,
  SRU/Z39.50, limites e autorização.
- Não declarar a criação como parte deste smoke: a gravação requer submissão
  explícita pelo operador e é coberta por outros testes de obra.
