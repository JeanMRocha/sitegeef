export type PublicCatalogCqlField =
  | "anywhere"
  | "title"
  | "author"
  | "publisher"
  | "subject"
  | "isbn"
  | "language"
  | "series"
  | "edition"
  | "publication_year"
  | "classification"
  | "publication_place"
  | "resource_type";

export type PublicCatalogCqlAst =
  | { type: "term"; field: PublicCatalogCqlField; value: string; relation?: "exact" }
  | { type: "adjacent"; field: PublicCatalogCqlField; values: string[] }
  | { type: "allWindow"; field: PublicCatalogCqlField; values: string[]; windowSize: number }
  | { type: "and" | "or"; left: PublicCatalogCqlAst; right: PublicCatalogCqlAst }
  | { type: "prox"; left: PublicCatalogCqlAst; right: PublicCatalogCqlAst; distance: { comparison: "<" | "<=" | "=" | ">=" | ">" | "<>"; value: number }; ordered: boolean }
  | { type: "not"; expression: PublicCatalogCqlAst };
export type PublicCatalogCqlSort = {
  field: "title" | "author" | "publisher" | "language" | "series";
  direction: "asc" | "desc";
};
export type PublicCatalogCqlQuery = { ast: PublicCatalogCqlAst; sort: PublicCatalogCqlSort[] | null };

type CqlContext = "dc" | "bath" | "bib";

type Token =
  | { type: "word" | "phrase"; value: string }
  | { type: "operator"; value: "and" | "or" | "not" }
  | { type: "prox"; value: string }
  | { type: "equals" | "exactEquals" | "open" | "close" };

const fields: Record<string, PublicCatalogCqlField> = {
  anywhere: "anywhere",
  "cql.serverchoice": "anywhere",
  title: "title",
  "dc.title": "title",
  author: "author",
  creator: "author",
  "dc.creator": "author",
  publisher: "publisher",
  "dc.publisher": "publisher",
  type: "resource_type",
  "dc.type": "resource_type",
  subject: "subject",
  "dc.subject": "subject",
  isbn: "isbn",
  "bath.isbn": "isbn",
  language: "language",
  "dc.language": "language",
  series: "series",
  "dc.series": "series",
  "bib.titleabbreviated": "title",
  "bib.titleuniform": "title",
  "bib.titletranslated": "title",
  "bib.titlealternative": "title",
  "bib.titleseries": "series",
  "bib.name": "author",
  "bib.namepersonal": "author",
  "bib.namepersonalfamily": "author",
  "bib.namepersonalgiven": "author",
  "bib.namecorporate": "author",
  "bib.nameconference": "author",
  "bib.subjectplace": "subject",
  "bib.subjecttitle": "subject",
  "bib.subjectname": "subject",
  "bib.subjectoccupation": "subject",
  "bib.edition": "edition",
  "bib.dateissued": "publication_year",
  "bib.classification": "classification",
  "bib.originplace": "publication_place",
};

const contextSetUris = new Map<string, CqlContext>([
  ["info:srw/context-sets/1/dc-v1.1", "dc"],
  ["info:srw/cql-context-set/1/dc-v1.1", "dc"],
  ["http://zing.z3950.org/cql/bath/2.0/", "bath"],
  ["info:srw/cql-context-set/1/bib-v1", "bib"],
]);

function readContextAssignments(input: string) {
  const prefixes = new Map<string, CqlContext>();
  let defaultContext: CqlContext | null = null;
  let query = input;

  while (query.trimStart().startsWith(">")) {
    const match = query.match(/^\s*>\s*(?:([a-z][a-z\d_-]*)\s*)?=\s*(?:"([^"]+)"|([^\s]+))\s*/i);
    if (!match) throw new PublicCatalogCqlError("A atribuição de context set precisa usar >prefix=\"URI\".");
    const shortName = match[1]?.toLowerCase() ?? null;
    const identifier = (match[2] ?? match[3] ?? "").toLowerCase();
    const context = contextSetUris.get(identifier);
    if (!context) throw new PublicCatalogCqlError("URI de context set CQL não reconhecida para o catálogo GEEF.");
    if (shortName === "cql") throw new PublicCatalogCqlError("O prefixo cql é reservado e não pode ser reatribuído.");
    if (shortName) {
      if (prefixes.has(shortName)) throw new PublicCatalogCqlError(`O prefixo CQL ${shortName} foi atribuído mais de uma vez.`);
      prefixes.set(shortName, context);
    } else {
      if (defaultContext) throw new PublicCatalogCqlError("A consulta aceita uma única atribuição de context set padrão.");
      defaultContext = context;
    }
    query = query.slice(match[0].length);
  }

  return { query, prefixes, defaultContext };
}

function resolveFieldName(
  input: string,
  prefixes: Map<string, CqlContext>,
  defaultContext: CqlContext | null,
) {
  const normalized = input.toLowerCase();
  const separator = normalized.indexOf(".");
  if (separator >= 0) {
    const prefix = normalized.slice(0, separator);
    const localName = normalized.slice(separator + 1);
    const context = prefixes.get(prefix)
      ?? (prefix === "dc" || prefix === "bath" || prefix === "bib" ? prefix : null);
    if (!context) return undefined;
    return fields[`${context}.${localName}`];
  }

  if (defaultContext) {
    return fields[`${defaultContext}.${normalized}`];
  }
  return fields[normalized];
}

export class PublicCatalogCqlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PublicCatalogCqlError";
  }
}

function tokenize(query: string): Token[] {
  const tokens: Token[] = [];
  for (let index = 0; index < query.length;) {
    const character = query[index];
    if (/\s/.test(character)) {
      index += 1;
      continue;
    }
    if (character === "(") {
      tokens.push({ type: "open" });
      index += 1;
      continue;
    }
    if (character === ")") {
      tokens.push({ type: "close" });
      index += 1;
      continue;
    }
    if (character === "=") {
      if (query[index + 1] === "=") {
        tokens.push({ type: "exactEquals" });
        index += 2;
      } else {
        tokens.push({ type: "equals" });
        index += 1;
      }
      continue;
    }
    if (character === '"') {
      index += 1;
      let value = "";
      let closed = false;
      while (index < query.length) {
        const current = query[index];
        if (current === '"') {
          index += 1;
          closed = true;
          break;
        }
        if (current === "\\") {
          const next = query[index + 1];
          if (next === undefined) throw new PublicCatalogCqlError("A barra invertida final precisa escapar um caractere dentro da frase.");
          value += next;
          index += 2;
          continue;
        }
        value += current;
        index += 1;
      }
      if (!closed) throw new PublicCatalogCqlError("A frase CQL tem aspas sem fechamento.");
      tokens.push({ type: "phrase", value });
      continue;
    }

    const proxPrefix = query.slice(index).match(/^(?:cql\.)?prox(?=\/|\s|$)/i)?.[0];
    if (proxPrefix) {
      const start = index;
      while (index < query.length && !/[\s()]/.test(query[index])) index += 1;
      tokens.push({ type: "prox", value: query.slice(start, index) });
      continue;
    }

    const start = index;
    while (index < query.length && !/[\s()="]/.test(query[index])) index += 1;
    if (start === index) throw new PublicCatalogCqlError("A consulta contém um símbolo não aceito.");
    const value = query.slice(start, index);
    const operator = value.toLowerCase();
    if (operator === "and" || operator === "or" || operator === "not") {
      tokens.push({ type: "operator", value: operator });
    } else {
      tokens.push({ type: "word", value });
    }
  }
  return tokens;
}

export function parsePublicCatalogCqlQuery(input: string): PublicCatalogCqlQuery {
  const rawQuery = input.trim();
  if (!rawQuery) throw new PublicCatalogCqlError("Informe uma consulta CQL.");
  if (rawQuery.length > 500) throw new PublicCatalogCqlError("A consulta CQL aceita até 500 caracteres.");

  const { query, prefixes, defaultContext } = readContextAssignments(rawQuery);
  if (!query.trim()) throw new PublicCatalogCqlError("Informe uma busca após a atribuição de context set.");

  const tokens = tokenize(query);
  let cursor = 0;
  let depth = 0;
  let termCount = 0;
  const peek = () => tokens[cursor];
  const consume = () => tokens[cursor++];
  const cqlRelations = new Set(["any", "cql.any", "all", "cql.all", "exact", "cql.exact", "adj", "cql.adj"]);

  function parseTerm(): PublicCatalogCqlAst {
    const fieldToken = consume();
    if (!fieldToken || (fieldToken.type !== "word" && fieldToken.type !== "phrase")) {
      throw new PublicCatalogCqlError("Cada termo deve começar com um campo, como title ou dc.creator.");
    }
    if (fieldToken.type === "word" && fieldToken.value.toLowerCase() === "sortby") {
      throw new PublicCatalogCqlError("sortBy precisa vir depois de uma cláusula de busca.");
    }

    let field: PublicCatalogCqlField = "anywhere";
    let relation: "equals" | "any" | "all" | "exact" | "adj" = "equals";
    let relationWindowSize: number | null = null;
    let valueToken: Token = fieldToken;
    const relationToken = peek();
    const relationValue = relationToken?.type === "word" ? relationToken.value.toLowerCase() : "";
    const relationBase = relationValue.split("/")[0];
    const hasExplicitRelation = relationToken?.type === "equals" || relationToken?.type === "exactEquals"
      || (relationToken?.type === "word" && (cqlRelations.has(relationValue) || cqlRelations.has(relationBase)));
    if (fieldToken.type === "word" && hasExplicitRelation) {
      const selectedField = resolveFieldName(fieldToken.value, prefixes, defaultContext);
      if (!selectedField) throw new PublicCatalogCqlError(`Campo CQL não suportado: ${fieldToken.value}.`);
      field = selectedField;
      const consumedRelation = consume();
      if (consumedRelation.type === "exactEquals") {
        relation = "exact";
      } else if (consumedRelation.type === "equals") {
        const modifierToken = peek();
        if (modifierToken?.type === "word" && modifierToken.value.startsWith("/")) {
          consume();
          let modifier = modifierToken.value.slice(1).toLowerCase();
          if (!modifier) {
            const spacedModifier = consume();
            if (!spacedModifier || spacedModifier.type !== "word") {
              throw new PublicCatalogCqlError("Informe um modificador após a barra da relação.");
            }
            modifier = spacedModifier.value.toLowerCase();
          }
          if (modifier !== "string") {
            throw new PublicCatalogCqlError(`Modificador de igualdade CQL não suportado: ${modifier}.`);
          }
          relation = "exact";
        }
      } else if (consumedRelation.type === "word") {
        const normalizedRelation = consumedRelation.value.toLowerCase();
        const [baseRelation, ...modifiers] = normalizedRelation.split("/");
        relation = baseRelation.endsWith("all") ? "all" : baseRelation.endsWith("exact") ? "exact"
          : baseRelation.endsWith("adj") ? "adj" : "any";
        const nextRelationToken = peek();
        if (!modifiers.length && nextRelationToken?.type === "word" && nextRelationToken.value === "/") {
          consume();
          const spacedModifier = consume();
          if (!spacedModifier || spacedModifier.type !== "word") {
            throw new PublicCatalogCqlError("Informe um modificador após a barra da relação.");
          }
          modifiers.push(spacedModifier.value.toLowerCase());
        }
        if (modifiers.length) {
          if (relation !== "all" || modifiers.length !== 1 || modifiers[0] !== "windowsize") {
            throw new PublicCatalogCqlError("A relação CQL aceita somente o modificador all/windowSize.");
          }
          if (peek()?.type !== "equals") throw new PublicCatalogCqlError("Informe windowSize=N na relação all.");
          consume();
          const sizeToken = consume();
          if (sizeToken?.type !== "word" || !/^\d+$/.test(sizeToken.value)) {
            throw new PublicCatalogCqlError("windowSize precisa ser um número inteiro.");
          }
          relationWindowSize = Number(sizeToken.value);
          if (relationWindowSize < 1 || relationWindowSize > 20) {
            throw new PublicCatalogCqlError("windowSize aceita valores entre 1 e 20.");
          }
        }
      }
      valueToken = consume() as Token;
      if (!valueToken || (valueToken.type !== "word" && valueToken.type !== "phrase")) {
        throw new PublicCatalogCqlError("Informe um valor após o operador =.");
      }
    }

    const value = valueToken.value.trim();
    if (!value) throw new PublicCatalogCqlError("O valor de busca não pode ficar vazio.");
    if (value.length > 120) throw new PublicCatalogCqlError("Cada valor CQL aceita até 120 caracteres.");
    if (relation === "exact") {
      termCount += 1;
      if (termCount > 8) throw new PublicCatalogCqlError("A consulta CQL aceita até oito termos.");
      return { type: "term", field, value, relation: "exact" };
    }
    const values = relation === "equals" ? [value] : value.split(/\s+/).filter(Boolean);
    termCount += values.length;
    if (termCount > 8) throw new PublicCatalogCqlError("A consulta CQL aceita até oito termos.");
    if (relation === "adj") {
      if (values.some((term) => !/^[\p{L}\p{N}]+$/u.test(term))) {
        throw new PublicCatalogCqlError("adj aceita somente palavras simples separadas por espaços.");
      }
      return { type: "adjacent", field, values };
    }
    if (relation === "all" && relationWindowSize !== null) {
      if (values.length < 2 || values.some((term) => !/^[\p{L}\p{N}]+$/u.test(term))) {
        throw new PublicCatalogCqlError("all/windowSize exige ao menos duas palavras simples.");
      }
      return { type: "allWindow", field, values, windowSize: relationWindowSize };
    }
    return values.slice(1).reduce<PublicCatalogCqlAst>((expression, term) => ({
      type: relation === "all" ? "and" : "or",
      left: expression,
      right: { type: "term", field, value: term },
    }), { type: "term", field, value: values[0] });
  }

  function parsePrimary(): PublicCatalogCqlAst {
    if (peek()?.type !== "open") return parseTerm();
    consume();
    depth += 1;
    if (depth > 5) throw new PublicCatalogCqlError("A consulta CQL aceita até cinco níveis de parênteses.");
    const expression = parseBoolean();
    if (peek()?.type !== "close") throw new PublicCatalogCqlError("Há um parêntese sem fechamento.");
    consume();
    depth -= 1;
    return expression;
  }

  function parseBoolean(): PublicCatalogCqlAst {
    let expression = parsePrimary();
    while (peek()?.type === "operator" || peek()?.type === "prox") {
      const token = consume() as Extract<Token, { type: "operator" | "prox" }>;
      const right = parsePrimary();
      if (token.type === "prox") {
        if (expression.type !== "term" || right.type !== "term" || expression.field !== right.field
          || expression.relation === "exact" || right.relation === "exact"
          || !/^[\p{L}\p{N}]+$/u.test(expression.value) || !/^[\p{L}\p{N}]+$/u.test(right.value)) {
          throw new PublicCatalogCqlError("prox aceita dois termos simples, de uma palavra e do mesmo índice.");
        }
        const modifierText = token.value.replace(/^(?:cql\.)?prox/i, "");
        if (modifierText && (!modifierText.startsWith("/") || modifierText.endsWith("/") || modifierText.includes("//"))) {
          throw new PublicCatalogCqlError("Os modificadores de prox devem ser separados por uma única barra e ter valores completos.");
        }
        const modifiers = modifierText ? modifierText.slice(1).split("/") : [];
        const seen = new Set<string>();
        let distance: { comparison: "<" | "<=" | "=" | ">=" | ">" | "<>"; value: number } = { comparison: "<=" , value: 1 };
        let ordered = false;
        for (const modifier of modifiers) {
          const distanceMatch = modifier.match(/^distance(<=|>=|<>|=|<|>)(\d+)$/i);
          if (distanceMatch) {
            if (seen.has("distance")) throw new PublicCatalogCqlError("prox aceita um único modificador distance.");
            const value = Number(distanceMatch[2]);
            if (value > 20) throw new PublicCatalogCqlError("prox distance aceita valores entre 0 e 20.");
            seen.add("distance");
            distance = { comparison: distanceMatch[1] as typeof distance.comparison, value };
            continue;
          }
          const modifierName = ["ordered", "unordered"].includes(modifier.toLowerCase())
            ? "order"
            : modifier.split("=")[0].toLowerCase();
          if (seen.has(modifierName)) throw new PublicCatalogCqlError(`prox repete o modificador ${modifierName}.`);
          seen.add(modifierName);
          if (modifier.toLowerCase() === "ordered") ordered = true;
          else if (modifier.toLowerCase() === "unordered") ordered = false;
          else if (modifier.toLowerCase() === "unit=word") { /* Distância definida sobre palavras no GEEF. */ }
          else throw new PublicCatalogCqlError(`Modificador prox não suportado: ${modifier}.`);
        }
        expression = { type: "prox", left: expression, right, distance, ordered };
        continue;
      }
      const operator = token.value;
      if (operator === "and") expression = { type: "and", left: expression, right };
      else if (operator === "or") expression = { type: "or", left: expression, right };
      else expression = { type: "and", left: expression, right: { type: "not", expression: right } };
    }
    return expression;
  }

  const expression = parseBoolean();
  let sort: PublicCatalogCqlSort[] | null = null;
  const sortByToken = peek();
  if (sortByToken?.type === "word" && sortByToken.value.toLowerCase() === "sortby") {
    consume();
    const indexToken = consume();
    if (!indexToken || indexToken.type !== "word") throw new PublicCatalogCqlError("Informe um índice bibliográfico após sortBy.");
    const sortKeys = indexToken.value.split(",");
    if (sortKeys.length > 3) throw new PublicCatalogCqlError("sortBy aceita até três índices bibliográficos.");
    const normalizedSort: PublicCatalogCqlSort[] = [];
    for (const sortKey of sortKeys) {
      const [index, modifier, ...extraModifiers] = sortKey.split("/");
      const field = resolveFieldName(index, prefixes, defaultContext);
      if (!field) throw new PublicCatalogCqlError(`Índice CQL não suportado para ordenação: ${index}.`);
      if (normalizedSort.some((item) => item.field === field)) throw new PublicCatalogCqlError(`O índice ${index} aparece mais de uma vez em sortBy.`);
      if (extraModifiers.length || (modifier && !["sort.ascending", "sort.descending"].includes(modifier.toLowerCase()))) {
        throw new PublicCatalogCqlError("A ordenação CQL aceita somente sort.ascending ou sort.descending.");
      }
      normalizedSort.push({ field: field as PublicCatalogCqlSort["field"], direction: modifier?.toLowerCase() === "sort.descending" ? "desc" : "asc" });
    }
    sort = normalizedSort;
  }
  if (cursor !== tokens.length) {
    if (peek()?.type === "close") throw new PublicCatalogCqlError("Há um parêntese sem abertura.");
    throw new PublicCatalogCqlError("A consulta contém um operador ou termo fora de posição.");
  }
  return { ast: expression, sort };
}

export function parsePublicCatalogCql(input: string): PublicCatalogCqlAst {
  return parsePublicCatalogCqlQuery(input).ast;
}
