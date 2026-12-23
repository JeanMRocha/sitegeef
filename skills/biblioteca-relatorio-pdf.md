# Exportação PDF dos relatórios da Biblioteca

## Objetivo

Gerar PDF paginado no servidor a partir dos mesmos filtros, métricas e datasets
disponíveis no CSV e na página de impressão.

## Quando usar

Ao alterar o endpoint `/api/admin/biblioteca/relatorios/pdf`, a composição dos
relatórios ou os limites de exportação.

## Padrão

- Reutilizar as Server Actions de consulta da Biblioteca; elas aplicam a
  permissão efetiva antes de produzir dados.
- Construir conteúdo tipado em `BibliotecaReportPdfSection` e gerar com PDFKit
  em runtime Node, páginas A4 horizontais, colunas paginadas e rodapé numerado.
- Não incluir conjuntos, métricas, fórmulas ou filtros que não foram
  selecionados; consultas de empréstimos seguem o período e dimensões atuais.
- Limitar a 10 mil linhas e 25 MB. Responder com PDF privado, sem cache e
  `nosniff`; nunca registrar dados do arquivo no log.
- Testar bytes `%PDF-`, cabeçalhos, autorização e limites; executar o smoke
  autenticado no Supabase Docker local.

## Considerações

PDF usa a fonte padrão Helvetica e normaliza texto para os caracteres
WinAnsi suportados. A página **Versão para impressão** segue disponível para
quem precisar da renderização HTML e do diálogo do navegador.
