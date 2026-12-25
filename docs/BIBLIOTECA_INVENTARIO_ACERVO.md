# Inventário do acervo da Biblioteca

## Fluxo de uso

1. Abra **Administração → Biblioteca → Inventário do acervo**.
2. Crie uma sessão com título e observação opcional. O sistema congela a lista
   dos exemplares existentes naquele momento; novos registros não alteram esse
   snapshot. Opcionalmente escolha localização e assunto/categoria. Sem filtros,
   a sessão inclui todo o acervo; com ambos, somente exemplares que atendem aos
   dois critérios entram no snapshot. O filtro de assunto considera todos os
   assuntos atribuídos à obra, não apenas o principal. Também é possível incluir
   só exemplares com uma situação específica. Situações marcadas **Ignorar no inventário** são
   sempre excluídas do snapshot, mesmo quando escolhidas no filtro. O escopo fica
   gravado no histórico.
3. Operadores com acesso à Biblioteca podem bipar ou digitar códigos na mesma
   sessão. A leitura repetida de um código é idempotente.
   Também podem importar um TXT/CSV UTF-8 com um código por linha (até 5000
   códigos e 2 MB); CSV pode começar com cabeçalho opcional `codigo`. Aspas
   precisam estar balanceadas e delimitadores não são aceitos no código.
   Duplicatas dentro do arquivo são ignoradas e mostradas no resumo; códigos
   do snapshot ficam como localizados e códigos desconhecidos como extras, sem
   alterar a situação do exemplar.
4. Códigos do snapshot ficam como localizados. Códigos que não estavam no
   snapshot aparecem como extras para conciliação.
5. Ao encerrar, exemplares ainda pendentes ficam como **não localizados**.
   Nenhum exemplar é excluído, marcado como perdido ou removido de empréstimo.
   A equipe deve revisar cada ausência e registrar a decisão no fluxo de
   manutenção do catálogo.

O histórico permite filtrar pelo estado e por datas de início inclusivas. A
lista usa páginas de 20 sessões e informa quantos registros correspondem aos
filtros. Datas inválidas e períodos invertidos são recusados.

Na sessão, **Exportar reconciliação CSV** baixa todos os códigos do snapshot e
extras com resultado, obra, situação atual e data da leitura. O arquivo inclui
estado, escopo e data de abertura da sessão; a exportação exige permissão da
Biblioteca e não altera a contagem.

## Segurança e dados

A equipe com permissão de consulta pode acessar o histórico, abrir sessões e
exportar a reconciliação. Criar snapshot, registrar códigos e encerrar uma
sessão exigem `pode_biblioteca_operar`; os formulários correspondentes são
ocultados do perfil de consulta e as ações conferem a permissão no servidor.

As tabelas não aceitam escrita direta de usuários autenticados. As operações
passam por funções transacionais que exigem a permissão efetiva
`pode_biblioteca`, gravam o usuário que iniciou/conferiu/encerrou e bloqueiam
sessões encerradas. A Livraria e os leitores não podem ler nem alterar o
inventário.

O relatório da sessão exibe o estado atual do exemplar; isso é informativo e
não altera a circulação. Uma ausência durante o inventário não prova perda:
exemplares emprestados ou em processamento devem ser conciliados pela equipe.
As situações de estado são configuradas em **Biblioteca → Cadastros do catálogo
→ Situações dos exemplares**. Estados como emprestado e reservado continuam
incluídos quando sua regra não manda ignorá-los.

## Verificação local

```powershell
npm run db:local:prepare
npm run db:local:reset
npm run db:local:import
npm run db:local:test-rls
npm run type-check
npm test
```

O teste SQL exercita o papel da Biblioteca, nega acesso ao papel da Livraria,
confere leitura conhecida e código extra, encerra com pendências e confirma que
o estado dos exemplares não foi alterado. Também verifica a RPC em lote,
contagem de códigos repetidos e negação de escrita para Livraria. Esse fluxo
local não aplica migrations no projeto Supabase remoto.
