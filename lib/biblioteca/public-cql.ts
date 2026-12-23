export type PublicCatalogCqlField =
  | "anywhere"
  | "title"
  | "author"
  | "publisher"
  | "subject"
  | "isbn"
  | "language"
  | "series";

export type PublicCatalogCqlAst =
  | { type: "term"; field: PublicCatalogCqlField; value: string }
  | { type: "and" | "or"; left: PublicCatalogCqlAst; right: PublicCatalogCqlAst }
  | { type: "not"; expression: PublicCatalogCqlAst };

type Token =
  | { type: "word" | "phrase"; value: string }
  | { type: "operator"; value: "and" | "or" | "not" }
  | { type: "equals" | "open" | "close" };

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
  subject: "subject",
  "dc.subject": "subject",
  isbn: "isbn",
  "bath.isbn": "isbn",
  language: "language",
  "dc.language": "language",
  series: "series",
  "dc.series": "series",
};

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
      tokens.push({ type: "equals" });
      index += 1;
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
          if (next !== '"' && next !== "\\") {
            throw new PublicCatalogCqlError("Use barra invertida somente para escapar aspas ou outra barra dentro de uma frase.");
          }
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

export function parsePublicCatalogCql(input: string): PublicCatalogCqlAst {
  const query = input.trim();
  if (!query) throw new PublicCatalogCqlError("Informe uma consulta CQL.");
  if (query.length > 500) throw new PublicCatalogCqlError("A consulta CQL aceita até 500 caracteres.");

  const tokens = tokenize(query);
  let cursor = 0;
  let depth = 0;
  let termCount = 0;
  const peek = () => tokens[cursor];
  const consume = () => tokens[cursor++];

  function parseTerm(): PublicCatalogCqlAst {
    const fieldToken = consume();
    if (!fieldToken || fieldToken.type !== "word") {
      throw new PublicCatalogCqlError("Cada termo deve começar com um campo, como title ou dc.creator.");
    }
    const field = fields[fieldToken.value.toLowerCase()];
    if (!field) throw new PublicCatalogCqlError(`Campo CQL não suportado: ${fieldToken.value}.`);
    if (peek()?.type !== "equals") throw new PublicCatalogCqlError("Use o operador = entre o campo e o valor.");
    consume();
    const valueToken = consume();
    if (!valueToken || (valueToken.type !== "word" && valueToken.type !== "phrase")) {
      throw new PublicCatalogCqlError("Informe um valor após o operador =.");
    }
    const value = valueToken.value.trim();
    if (!value) throw new PublicCatalogCqlError("O valor de busca não pode ficar vazio.");
    if (value.length > 120) throw new PublicCatalogCqlError("Cada valor CQL aceita até 120 caracteres.");
    termCount += 1;
    if (termCount > 8) throw new PublicCatalogCqlError("A consulta CQL aceita até oito termos.");
    return { type: "term", field, value };
  }

  function parsePrimary(): PublicCatalogCqlAst {
    if (peek()?.type !== "open") return parseTerm();
    consume();
    depth += 1;
    if (depth > 5) throw new PublicCatalogCqlError("A consulta CQL aceita até cinco níveis de parênteses.");
    const expression = parseOr();
    if (peek()?.type !== "close") throw new PublicCatalogCqlError("Há um parêntese sem fechamento.");
    consume();
    depth -= 1;
    return expression;
  }

  function parseAnd(): PublicCatalogCqlAst {
    let expression = parsePrimary();
    while (peek()?.type === "operator" && (peek() as Extract<Token, { type: "operator" }>).value !== "or") {
      const operator = (consume() as Extract<Token, { type: "operator" }>).value;
      const right = parsePrimary();
      expression = operator === "not"
        ? { type: "and", left: expression, right: { type: "not", expression: right } }
        : { type: "and", left: expression, right };
    }
    return expression;
  }

  function parseOr(): PublicCatalogCqlAst {
    let expression = parseAnd();
    while (peek()?.type === "operator" && (peek() as Extract<Token, { type: "operator" }>).value === "or") {
      consume();
      expression = { type: "or", left: expression, right: parseAnd() };
    }
    return expression;
  }

  const expression = parseOr();
  if (cursor !== tokens.length) {
    if (peek()?.type === "close") throw new PublicCatalogCqlError("Há um parêntese sem abertura.");
    throw new PublicCatalogCqlError("A consulta contém um operador ou termo fora de posição.");
  }
  return expression;
}
