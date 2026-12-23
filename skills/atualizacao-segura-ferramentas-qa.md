# Atualização segura das ferramentas de QA do GEEF

## Objetivo

Atualizar Vitest, Vite, ESLint e typescript-eslint em conjunto, mantendo os
plugins compatíveis, registrando a resolução no lockfile e comprovando a
suíte, o build e a auditoria de dependências.

## Quando usar

- `npm audit` aponta vulnerabilidades em dependências de desenvolvimento.
- Uma versão corrigida de Vitest exige mudança de major ou novos peers.
- O ESLint ou o parser TypeScript precisa avançar para uma faixa compatível.

## Procedimento

1. Consultar os guias oficiais de migração e os peers/engines publicados dos
   pacotes alvo. Conferir `node --version`, versões diretas instaladas e
   `npm audit` antes de editar.
2. Atualizar Vitest e os pacotes `@vitest/*` usados pelo projeto na mesma
   versão. Declarar `vite` como dependência direta, pois Vitest 5 o exige como
   peer. Escolher uma versão do Vite que atenda ao peer e aos avisos de
   segurança.
3. Atualizar `@typescript-eslint/parser` e `@typescript-eslint/eslint-plugin`
   juntos. A versão 8 exige ESLint `^8.57.0` ou mais recente dentro da linha 8.
4. Revisar mudanças de comportamento entre majors. Vitest 5 muda o padrão de
   `clearMocks`; quando a suíte dependia do histórico entre testes, fixar
   `clearMocks: false` explicitamente para conservar o comportamento anterior.
5. Deixar o npm atualizar `package-lock.json`; não editar o lockfile à mão.
6. Executar `npm audit --audit-level=low`, `npm test`, `npm run type-check`,
   `npm run lint` e `npm run build`. Não executar build do Next ao mesmo tempo
   que `next dev`, pois ambos escrevem artefatos `.next`.
7. Inspecionar `git status` e `git diff`. O build pode reescrever
   `next-env.d.ts`; restaurar a referência versionada específica do checkout
   quando a alteração for só artefato gerado. Preservar arquivos já alterados
   pelo usuário.
8. Registrar no commit o manifesto, lockfile, configuração de teste e este
   procedimento. Não incluir `.env.local`, snapshots locais ou relatórios de
   execução.

## Estado verificado em 2026-12-23

- Node 24.19.0
- Vitest, `@vitest/coverage-v8` e `@vitest/ui`: 5.1.2
- Vite: 6.4.6
- ESLint: 8.57.1
- `@typescript-eslint/parser` e `@typescript-eslint/eslint-plugin`: 8.77.0
- Vitest: 70 arquivos e 481 testes aprovados
- `npm run type-check` e `npm run build`: aprovados
- `npm audit --audit-level=low`: zero vulnerabilidades
- `npm run lint`: zero erros; avisos preexistentes permanecem

## Considerações

- Os números de versão acima registram a validação desta data; não são uma
  recomendação permanente de versões futuras.
- Atualizações maiores devem ser guiadas pela migração oficial e pela execução
  da suíte inteira. Evitar `--force` como rotina; se o npm exigir, primeiro
  alinhar no manifesto todos os pacotes e peers e só então validar a árvore
  instalada e o lockfile.
- O teste local usa dados sintéticos ou a cópia Docker autorizada. Este fluxo
  não aplica migrations nem escreve em Supabase remoto.
