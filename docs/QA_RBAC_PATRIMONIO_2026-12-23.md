# Auditoria RBAC local — Patrimônio

**Data:** 23/12/2026  
**Escopo:** metadados PostgreSQL local e actions de `app/admin/patrimonio`.  
**Dados de negócio:** nenhuma linha consultada ou modificada.  
**Ambiente remoto:** não acessado.

## Resultado

A tabela `public.bens_patrimoniais` está sem Row Level Security no banco Docker
local (`relrowsecurity = false`, `relforcerowsecurity = false`). O catálogo
mostra ACL explícita `anon=arwdDxt` e `authenticated=arwdDxt`. Sem RLS, essas
permissões não são limitadas por policies da tabela.

O layout `app/admin/patrimonio/layout.tsx` aplica `AdminModuleGate` com
`pode_financeiro` ou perfil `patrimonio` à navegação da interface. As funções
de servidor em `app/admin/patrimonio/actions.ts` criam o cliente de sessão e
executam SELECT, INSERT, UPDATE e DELETE sem repetir a autorização. A tabela
contém responsável, localização, valor e URL de termo de doação.

## Evidência e alcance

A consulta somente de catálogo executada no Docker local foi:

```sql
select c.relname, c.relrowsecurity, c.relforcerowsecurity,
       coalesce(array_to_string(c.relacl, ','), 'DEFAULT')
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'bens_patrimoniais';
```

Resultado: `bens_patrimoniais|f|f|postgres=arwdDxt/postgres,anon=arwdDxt/postgres,authenticated=arwdDxt/postgres,service_role=arwdDxt/postgres`.

Isto prova a configuração do banco local preparado neste checkout; não prova
que a mesma migration foi aplicada ao Supabase remoto. O gate visual não
substitui autorização de action nem política do banco.

## Próxima correção

Criar permissão RBAC explícita de Patrimônio, validá-la em todas as actions e
em RPCs de mutação, habilitar RLS e remover grants amplos de `anon` e
`authenticated`. Adicionar testes SQL positivos e negativos e smoke autenticado
para os perfis autorizados. Como a tela expõe pessoa responsável e valores
financeiros, a liberação desta alteração requer revisor LGPD identificado,
conforme `skills/lgpd-governanca.md`.
