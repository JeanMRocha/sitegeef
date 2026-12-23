# Padrão de campos bibliográficos personalizados GEEF

## Objetivo

Permitir que a Biblioteca armazene metadados próprios sem criar colunas SQL por
campo e sem expor valores internos no OPAC. Use este padrão para campos
configuráveis que pertencem ao registro de uma obra.

## Modelo

- `catalogo_campos_personalizados` contém rótulo, tipo, opções, estado e
  visibilidade pública.
- `catalogo_livro_campos_personalizados` guarda um valor por obra e definição.
- Tipos existentes: texto, número, data, URL, seleção e booleano.
- Definições são desativadas ou ocultadas para preservar histórico. Mudança de
  tipo/opções exige campo novo.

## Segurança e escrita

- RLS publica somente campos ativos com `exibir_no_opac=true` e valores ligados
  a obras ativas.
- A Biblioteca administra definições e valores; outros módulos só leem o que é
  público.
- Formulários validam valores e a RPC `library_set_work_custom_fields` valida
  novamente, limita 50 campos por obra e substitui os valores ativos numa única
  transação. Valores antigos de campos desativados permanecem preservados.
- Nunca construa nomes de colunas SQL a partir do rótulo do campo.

## Integração e QA

As definições são mantidas em `/admin/biblioteca/campos`; os valores por obra,
em `/admin/biblioteca/[id]/campos`. O OPAC mostra apenas campos públicos e a
busca geral consulta somente esses valores. O CSV bibliográfico administrativo
exporta os campos ativos, inclusive internos, na coluna JSON
`campos_personalizados`; a importação valida chaves contra campos ativos da
Biblioteca e só aplica valores a obras novas, sem sobrescrever registros já
existentes.

Validar parsing por tipo com Vitest, RLS por perfil, RPC em banco Docker,
renderização no OPAC, busca pública e ausência de valores internos. Manter a
migration como `prepared_local` até haver autorização e verificação separadas
para o projeto remoto.
