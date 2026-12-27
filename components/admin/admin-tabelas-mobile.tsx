"use client";

/* Realçador único das tabelas do admin no celular
   (Jean, 27/12/2026: tabela cortava à direita sem sinal de
   que puxa, igual ao menu antigo).

   As ~99 telas com .admin-table montam a tabela à mão, sem
   componente compartilhado e sem data-label. Em vez de
   reescrever cada tela, este realçador roda uma vez no
   layout do admin, lê o cabeçalho (thead) da própria tabela
   — fonte única do rótulo — e marca cada célula com
   data-rotulo. O CSS (styles/admin-tabelas-mobile.css) só
   transforma em cartão a tabela marcada; sem JS, a tabela
   continua rolável como hoje, com o sinal de rolagem do CSS.

   Decisão cartão × rolagem é regra pura em
   lib/admin-tabelas-mobile.ts. Relatório/impressão, tabela
   larga (>7 colunas) e estrutura complexa ficam em rolagem
   sinalizada com a primeira coluna fixa. Uma tela pode forçar
   rolagem com data-tabela-mobile="rolagem" na tabela. */

import { useEffect } from "react";

import {
  modoTabelaMobile,
  rotuloColuna,
} from "@/lib/admin-tabelas-mobile";

function aplicar(tabela: HTMLTableElement) {
  const cabecalhos = Array.from(
    tabela.querySelectorAll<HTMLTableCellElement>(":scope > thead th"),
  );
  const complexa =
    tabela.querySelector("td[colspan], th[colspan], td[rowspan], table") !==
    null;
  const modo = modoTabelaMobile({
    colunas: cabecalhos.length,
    relatorioOuMarcada:
      tabela.dataset.tabelaMobile === "rolagem" ||
      tabela.closest(".library-report-table-wrap, .library-report-print") !==
        null,
    estruturaComplexa: complexa,
  });

  tabela.dataset.tabelaMobile = modo;

  if (modo === "rolagem") {
    tabela.classList.remove("admin-tabela-cartao");
    tabela.classList.add("admin-tabela-rolagem");
    const pai = tabela.parentElement;
    if (pai) pai.classList.add("admin-tabela-rolagem-wrap");
    return;
  }

  const rotulos = cabecalhos.map((th, indice) =>
    rotuloColuna(th.textContent ?? "", indice, cabecalhos.length),
  );
  for (const linha of tabela.querySelectorAll<HTMLTableRowElement>(
    ":scope > tbody > tr, :scope > tfoot > tr",
  )) {
    const celulas = linha.querySelectorAll<HTMLTableCellElement>(
      ":scope > td, :scope > th",
    );
    celulas.forEach((celula, indice) => {
      const rotulo = rotulos[indice] ?? "";
      if (rotulo) celula.dataset.rotulo = rotulo;
      else delete celula.dataset.rotulo;
    });
  }
  tabela.classList.remove("admin-tabela-rolagem");
  tabela.classList.add("admin-tabela-cartao");
}

function aplicarTodas(raiz: ParentNode) {
  for (const tabela of raiz.querySelectorAll<HTMLTableElement>(
    "table.admin-table",
  )) {
    aplicar(tabela);
  }
}

export function AdminTabelasMobile() {
  useEffect(() => {
    const raiz = document.querySelector(".admin-layout");
    if (!raiz) return;

    aplicarTodas(raiz);

    /* Tabelas que nascem depois (filtros, abas, listas de
       cliente) entram na mesma base sem a tela saber. Só
       childList: marcar classe/atributo não redispara. */
    let agendado = 0;
    const observador = new MutationObserver(() => {
      cancelAnimationFrame(agendado);
      agendado = requestAnimationFrame(() => aplicarTodas(raiz));
    });
    observador.observe(raiz, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(agendado);
      observador.disconnect();
    };
  }, []);

  return null;
}
