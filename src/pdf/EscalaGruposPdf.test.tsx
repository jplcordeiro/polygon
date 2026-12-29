import { describe, it, expect } from "vitest";
import { EscalaGruposPdf } from "./EscalaGruposPdf";
import { TIPO_GRUPOS, type EscalaGrupos, type SaidaEscala } from "../lib/escala";
import { pesoDoTexto, textos } from "./textos.test-util";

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

function escalaDe(over: Partial<EscalaGrupos> = {}): EscalaGrupos {
  return {
    titulo: "Dezembro 2026",
    aviso: "",
    tipografia: TIPO_GRUPOS,
    diaDosGrupos: 0,
    colunas: 2,
    dias: [
      { data: "2026-12-06", dia: 6, saidas: [campo, zeze] },
      { data: "2026-12-13", dia: 13, saidas: [zeze, null] },
    ],
    ...over,
  };
}

const saiu = (e = escalaDe()) => textos(EscalaGruposPdf({ escala: e }));

describe("EscalaGruposPdf", () => {
  it("diz que é a tabela dos domingos, e de que mês", () => {
    const t = saiu().join(" ");
    expect(t).toContain("domingos");
    expect(t).toContain("Dezembro 2026");
  });

  it("não leva a data de geração", () => {
    expect(saiu().join(" ")).not.toMatch(/gerado/i);
  });

  it("abre cada domingo com o seu dia", () => {
    const t = saiu();
    expect(t).toContain("domingo 6");
    expect(t).toContain("domingo 13");
  });

  it("repete o dia em cada quadrado, para cada grupo ler a sua coluna sozinha", () => {
    const t = saiu();
    expect(t.filter((x) => x === "domingo 6")).toHaveLength(2);
    expect(t.filter((x) => x === "domingo 13")).toHaveLength(2);
  });

  it("fala em sábados quando os grupos saem no sábado", () => {
    const t = saiu(
      escalaDe({
        diaDosGrupos: 6,
        dias: [{ data: "2027-01-02", dia: 2, saidas: [campo, zeze] }],
      }),
    );
    expect(t).toContain("Saídas de campo · sábados");
    expect(t).toContain("sábado 2");
    expect(t.join(" ")).not.toMatch(/domingo/i);
  });

  it("segue a ordem local, grupos, território, dirigente", () => {
    const t = saiu();
    const ordem = ["Campo Rua\u00a0A", "Esperança · Tubiacanga", "Território 34", "Lucas"].map(
      (x) => t.indexOf(x),
    );
    expect(ordem.every((i) => i >= 0)).toBe(true);
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
  });

  it("destaca em negrito a observação, que é onde vão os grupos", () => {
    const documento = EscalaGruposPdf({ escala: escalaDe() });
    expect(pesoDoTexto(documento, "Esperança · Tubiacanga")).toBe(700);
    expect(pesoDoTexto(documento, "Território 34")).toBe(400);
    expect(pesoDoTexto(documento, "Lucas")).toBe(400);
  });

  it("não deixa uma letra sozinha na última linha do ponto de encontro", () => {
    const e = escalaDe({
      colunas: 1,
      dias: [{ data: "2026-12-06", dia: 6, saidas: [{ ...campo, local: "Campinho Rua A" }] }],
    });
    expect(saiu(e)).toContain("Campinho Rua\u00a0A");
  });

  it("não escreve nada no lugar do dirigente que falta", () => {
    expect(saiu().join(" ")).not.toMatch(/a definir/i);
  });

  it("célula vazia não tem texto", () => {
    const so = escalaDe({
      colunas: 2,
      dias: [{ data: "2026-12-13", dia: 13, saidas: [null, null] }],
    });
    expect(saiu(so)).toEqual(["Saídas de campo · domingos", "Dezembro 2026", "domingo 13", "domingo 13"]);
  });

  it("só desenha os avisos quando há texto", () => {
    expect(saiu().join(" ")).not.toContain("Avisos do mês");
    expect(saiu(escalaDe({ aviso: "Convites" })).join(" ")).toContain("Avisos do mês");
  });
});
