# QA local — revisão autenticada de MARCXML

**Data:** 23/12/2026

## Cenário

Com a conta sintética de operador, a suíte envia um registro MARCXML local de
QA pela seção **Importar arquivo bibliográfico**. A resposta aparece como
prévia, e **Revisar e criar obra** abre a tela de revisão com título, autor,
ISBN, editora e ano preenchidos. O teste não envia o formulário de criação e
não consulta provedores externos.

## Evidência

```powershell
$env:GEEF_LOCAL_QA_PORT = '3500'
npm run qa:local:library-module
```

Resultado: 51 grupos de verificação aprovados, sem exceções autenticadas; 51
páginas administrativas redirecionam a sessão anônima e 21 handlers de API
administrativos negam a sessão anônima com HTTP 403. O grupo de MARCXML sintético
confirma os campos pré-preenchidos e a não gravação.

O parser, a rota, o ISO 2709, a codificação MARC-8, as consultas SRU/Z39.50 e a
exportação MARC têm testes unitários/integração separados listados em
[`BIBLIOTECA_CATALOGACAO_REMOTA_SRU.md`](BIBLIOTECA_CATALOGACAO_REMOTA_SRU.md).
