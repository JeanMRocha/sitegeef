# Catalogação remota SRU — Biblioteca GEEF

## Objetivo

Consultar registros bibliográficos públicos em MARCXML via SRU/HTTPS ou pelo
protocolo Z39.50 nativo e reaproveitar campos catalográficos no cadastro de uma
obra, mantendo a confirmação com o operador.

## Fluxo

1. Em **Administração → Biblioteca → Copiar de catálogo remoto**, pesquise por
   título ou ISBN.
2. Escolha SRU (HTTPS) ou Z39.50 nativo. Ambos consultam o catálogo LCDB da
   Library of Congress e usam a mesma revisão manual antes de criar uma obra.
3. A tela mostra até dez registros e os campos reconhecidos.
4. **Revisar e criar obra** abre o cadastro local pré-preenchido. O operador
   pode corrigir os campos, selecionar autoridades locais e somente então
   confirmar a criação.

Também é possível enviar um arquivo MARCXML ou MARC21 ISO 2709 (`.mrc`), com até
1 MB e 500 registros bibliográficos válidos. O arquivo é lido em memória e não
é armazenado. A prévia mostra vinte registros por página, conta obras novas e
existentes e rejeita identificadores repetidos dentro do próprio arquivo. O
operador precisa percorrer todas as páginas e confirmar a criação antes da
gravação. O perfil de consulta pode abrir a prévia; somente quem tem
`pode_biblioteca_operar` pode confirmar a importação. A RPC MARC transacional reaproveita a importação
catalográfica autenticada, cria ou reutiliza autoridades ativas e liga todos os
assuntos a `catalogo_livro_assuntos`; o primeiro permanece como principal. Obras
existentes são ignoradas sem alterar metadados ou assuntos. Cada registro é
revalidado no banco, inclusive sob concorrência. O parser verifica o líder,
tamanho em bytes,
diretório, terminadores e limites de cada campo antes de converter o registro.
MARC-8 e UTF-8 são identificados pela posição 9 do líder; os campos MARC-8 são
convertidos para Unicode normalizado.

Os botões de exportação geram MARCXML ou MARC21 ISO 2709 (`.mrc`, UTF-8) para
os registros ativos do GEEF. Ambos incluem autores, editoras, assuntos ativos e
dados editoriais de publicação; não incluem exemplares, empréstimos, notas
internas nem dados pessoais. Cada exportação é limitada a 10.000 obras e 25 MB;
o ISO 2709 mantém comprimentos e posições calculados em bytes.

Referências: [servidor SRU da Library of Congress](https://loc.gov/standards/z3950/lcserver.html),
[lista de servidores SRU](https://www.loc.gov/standards/sru/resources/lcServers.html),
[estrutura de registros MARC 21](https://www.loc.gov/marc/specifications/specrecstruc.html),
[codificação de caracteres MARC 21](https://www.loc.gov/marc/specifications/specchargeneral.html) e
[esquema MARC21 Slim XML](https://www.loc.gov/standards/marcxml/xml/spy/spy.html).

## Campos MARC usados

| Campo | Destino no formulário GEEF |
|---|---|
| `001` | Identificação da fonte exibida para conferência |
| `020$a` | ISBN |
| `100$a`/`100$d`, `110$a`, `111$a` | Autor principal |
| `700$a`/`700$d`, `710$a`, `711$a` e `$e`/`$4` | Autores adicionais e papéis (autor, organizador, tradutor, ilustrador ou editor) |
| `600$a`, `610$a`, `611$a`, `630$a`, `648$a`, `650$a`, `651$a`, `653$a` | Assuntos ligados como autoridades; o primeiro termo é principal |
| `245$a` e `245$b` | Título |
| `250$a` | Edição |
| `260$a`/`264$a` | Local de publicação |
| `260$b`/`264$b` | Editora |
| `260$c`/`264$c` | Ano de publicação |
| `300$a` e `300$c` | Descrição física |
| `050$a` e `050$b` | Número de chamada |
| `082$a` | Classificação |

Na exportação, a classificação local vai em `084$a` com identificador de
esquema `GEEF`, e o número de chamada local em `090$a`; o sistema não presume
que os valores sigam DDC ou CDU.

O local de publicação só fica associado quando corresponde a uma autoridade
ativa já existente. O cadastro não cria automaticamente autoridades locais e
não importa sinopse, capa, disponibilidade ou exemplares.

## Limites de segurança e operação

- O host é fixo (`https://lx2.loc.gov/sru/lcdb`); não há parâmetro de URL
  arbitrário nem suporte a redirecionamentos, evitando SSRF.
- A consulta aceita de 2 a 100 caracteres, usa CQL de título ou ISBN, limita a
  resposta a 1 MB, a leitura a 8 segundos e os resultados a dez registros.
- DTD e XML inválido são recusados. Mensagens técnicas da fonte não são
  repassadas ao usuário.
- A leitura de arquivo usa o limite de 1 MB e aceita MARCXML direto, coleção
  MARCXML ou registros concatenados em ISO 2709. A importação é limitada a 500
  registros; arquivos ISO 2709 com mais de 10.000 registros são recusados pelo
  parser. O conteúdo não executa transformações nem consulta endereços externos.
- A busca e prévia exigem `pode_biblioteca_consultar`; a gravação exige
  `pode_biblioteca_operar`. Todas as operações também exigem o perfil
  `bibliotecario`.
- A consulta transmite título ou ISBN à Library of Congress. Não envia dados
  pessoais do GEEF.
- A busca Z39.50 usa exclusivamente `lx2.loc.gov:210/LCDB`, executa o cliente
  YAZ com argumentos fixos, aceita apenas consulta por título ou ISBN, limita a
  dez registros, 1 MB e oito segundos. O executável roda em diretório temporário
  isolado e o arquivo MARC é removido ao encerrar. No ambiente local sem YAZ, use
  SRU; o Docker de execução inclui o cliente YAZ.
- Uma falha ou indisponibilidade da fonte não impede criar obras pelo cadastro
  local normal.

## Verificação

`tests/biblioteca-sru-catalog.test.ts` cobre a construção do CQL, o endpoint
fixo, o mapeamento MARC, o limite de resultados e XML inválido. Também cobre
líder/diretório ISO 2709, campos UTF-8 e conversão MARC-8.
`tests/biblioteca-catalog-import-route.test.ts` cobre a separação de permissões,
o limite de tamanho, a prévia, duplicatas no arquivo, confirmação explícita e
gravação pela RPC autenticada. `tests/biblioteca-marc-import.test.ts` cobre a
identidade de catálogo e a conversão dos metadados MARC para o contrato da RPC.
`npm run db:local:test-marc-subjects` cobre a RPC no PostgreSQL local, incluindo
dois assuntos com um principal, rejeição atômica de termos duplicados,
preservação dos assuntos de uma obra existente e bloqueio de chamada sem
permissão de operação.
`tests/biblioteca-marcxml-export.test.ts` e
`tests/biblioteca-marcxml-export-route.test.ts` cobrem serialização XML e ISO
2709, escape de conteúdo, comprimentos em bytes, round-trip dos dados principais
e autorização do download.
`tests/biblioteca-z3950-catalog.test.ts` cobre o alvo fixo, o mapeamento de
consultas para título/ISBN, recusa de comandos embutidos e leitura dos registros
ISO 2709 devolvidos.

SRU e Z39.50 foram verificados com consultas públicas à Library of Congress. A
consulta Z39.50 executada no container de produção local, via YAZ 5.34.0,
retornou dois registros ISO 2709 para revisão e ambos foram lidos pelo parser do
GEEF. A prévia autenticada de um arquivo MARCXML sintético, o transporte dos
campos para a tela **Nova Obra** e a abertura da revisão sem gravar o registro
estão cobertos pelo smoke local em
[`QA_BIBLIOTECA_CATALOGACAO_MARC_2026-12-23.md`](QA_BIBLIOTECA_CATALOGACAO_MARC_2026-12-23.md).
O smoke não consulta serviços SRU/Z39.50 externos; a disponibilidade desses
provedores é verificada separadamente pelos testes e pela consulta pública
documentada acima.
