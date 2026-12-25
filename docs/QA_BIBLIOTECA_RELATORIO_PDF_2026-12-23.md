# QA — PDF de relatórios da Biblioteca

O botão **Baixar PDF** da tela de relatórios chama uma rota Node protegida pelas
mesmas actions de consulta usadas no relatório e no CSV. O arquivo inclui os
filtros ativos, métricas, fórmulas, agregações, tendências, associação,
financeiro e linhas de empréstimo conforme os datasets selecionados.

O gerador usa PDFKit com páginas A4 horizontais, tabelas paginadas e rodapé com
numeração. A exportação limita o conteúdo a 10 mil linhas e 25 MB, substitui
caracteres fora do conjunto suportado pela fonte padrão e responde com
`application/pdf`, `private, no-store` e `nosniff`.

## Verificação

```powershell
npx vitest run tests/biblioteca-report-pdf.test.ts tests/biblioteca-report-pdf-route.test.ts
npm run type-check
npm run qa:local:library-module
```

O smoke autenticado valida a tela, o download com sessão autorizada e o
cabeçalho `%PDF-`. O teste unitário cobre geração e limite de linhas; o teste
da rota cobre cabeçalhos de segurança, filtros encaminhados e negação de
permissão. A evidência usa Supabase Docker local e fixtures de QA.
