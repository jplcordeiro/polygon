import { describe, it, expect } from "vitest";
import { EscalaDomingosPdf } from "./EscalaDomingosPdf";
import { TIPO_DOMINGOS, type EscalaDomingos, type SaidaEscala } from "../lib/escala";
import { textos } from "./textos.test-util";

const campo: SaidaEscala = {
  periodo: "manha",
  local: "Campo Rua A",
  dirigente: "Lucas",
  territorios: ["34"],
  observacao: "Esperança · Tubiacanga",
};
const zeze: SaidaEscala = {
  periodo: "manha",
  local: "Casa da Zezé",
  dirigente: null,
  territorios: ["35"],
  observacao: null,
};

function escalaDe(over: Partial<EscalaDomingos> = {}): EscalaDomingos {
  return {
    titulo: "Dezembro 2026",
    aviso: "",
    tipografia: TIPO_DOMINGOS,
    colunas: 2,
    domingos: [
      { data: "2026-12-06", dia: 6, saidas: [campo, zeze] },
      { data: "2026-12-13", dia: 13, saidas: [zeze, null] },
    ],
    ...over,
  };
}

const saiu = (e = escalaDe()) => textos(EscalaDomingosPdf({ escala: e }));

describe("EscalaDomingosPdf", () => {
  it("diz que é a tabela dos domingos, e de que mês", () => {
    const t = saiu().join(" ");
    expect(t).toContain("Domingos");
    expect(t).toContain("Dezembro 2026");
  });

  it("não leva a data de geração", () => {
    expect(saiu().join(" ")).not.toMatch(/gerado/i);
  });

  it("abre cada domingo com o seu dia", () => {
    const t = saiu();
    expect(t).toContain("Domingo 6");
    expect(t).toContain("Domingo 13");
  });

  it("segue a ordem local, grupos, território, dirigente", () => {
    const t = saiu();
    const ordem = ["Campo Rua\u00a0A", "Esperança · Tubiacanga", "Território 34", "Lucas"].map(
      (x) => t.indexOf(x),
    );
    expect(ordem.every((i) => i >= 0)).toBe(true);
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
  });

  it("não deixa uma letra sozinha na última linha do ponto de encontro", () => {
    const e = escalaDe({
      colunas: 1,
      domingos: [{ data: "2026-12-06", dia: 6, saidas: [{ ...campo, local: "Campinho Rua A" }] }],
    });
    expect(saiu(e)).toContain("Campinho Rua\u00a0A");
  });

  it("não escreve nada no lugar do dirigente que falta", () => {
    expect(saiu().join(" ")).not.toMatch(/a definir/i);
  });

  it("célula vazia não tem texto", () => {
    const so = escalaDe({
      colunas: 2,
      domingos: [{ data: "2026-12-13", dia: 13, saidas: [null, null] }],
    });
    expect(saiu(so)).toEqual(["Saídas de campo · Domingos", "Dezembro 2026", "Domingo 13"]);
  });

  it("só desenha os avisos quando há texto", () => {
    expect(saiu().join(" ")).not.toContain("Avisos do mês");
    expect(saiu(escalaDe({ aviso: "Convites" })).join(" ")).toContain("Avisos do mês");
  });
});
