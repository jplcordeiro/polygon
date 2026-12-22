import { describe, it, expect } from "vitest";
import { EscalaSemanaPdf } from "./EscalaSemanaPdf";
import { TIPO_SEMANA, type EscalaSemana, type SaidaEscala } from "../lib/escala";
import { textos } from "./textos.test-util";

const salao: SaidaEscala = {
  periodo: "manha",
  local: "Salão do Reino",
  dirigente: "Kleber",
  territorios: ["6", "12"],
  observacao: "Cartas 18:30",
};
const campinho: SaidaEscala = {
  periodo: "tarde",
  local: "Campinho",
  dirigente: null,
  territorios: ["23"],
  observacao: null,
};

function escalaDe(over: Partial<EscalaSemana> = {}): EscalaSemana {
  return {
    titulo: "Julho 2026",
    aviso: "",
    tipografia: TIPO_SEMANA,
    semanas: [
      [
        { data: "2026-06-29", dia: 29, doMes: false, diaDaSemana: 1, saidas: [] },
        { data: "2026-06-30", dia: 30, doMes: false, diaDaSemana: 2, saidas: [] },
        { data: "2026-07-01", dia: 1, doMes: true, diaDaSemana: 3, saidas: [salao, campinho] },
        { data: "2026-07-02", dia: 2, doMes: true, diaDaSemana: 4, saidas: [] },
        { data: "2026-07-03", dia: 3, doMes: true, diaDaSemana: 5, saidas: [] },
        { data: "2026-07-04", dia: 4, doMes: true, diaDaSemana: 6, saidas: [] },
      ],
    ],
    ...over,
  };
}

const saiu = (e = escalaDe()) => textos(EscalaSemanaPdf({ escala: e }));

describe("EscalaSemanaPdf", () => {
  it("leva a faixa de segunda a sábado, sem domingo", () => {
    const t = saiu();
    expect(t).toContain("seg");
    expect(t).toContain("sáb");
    expect(t).not.toContain("dom");
  });

  it("com os grupos no sábado, a faixa vai de domingo a sexta", () => {
    const e = escalaDe();
    e.semanas = [e.semanas[0].map((d, i) => ({ ...d, diaDaSemana: i }))];
    const t = saiu(e);
    expect(t).toContain("dom");
    expect(t).not.toContain("sáb");
  });

  it("leva o mês, sem a data de geração", () => {
    const t = saiu().join(" ");
    expect(t).toContain("Julho 2026");
    expect(t).not.toMatch(/gerado/i);
  });

  it("não escreve nada no lugar do dirigente que falta", () => {
    expect(saiu().join(" ")).not.toMatch(/a definir/i);
  });

  it("leva o ponto de encontro antes do dirigente", () => {
    const t = saiu();
    expect(t.indexOf("Salão do Reino")).toBeLessThan(t.indexOf("Kleber"));
  });

  it("mostra a observação mesmo num dia com duas saídas", () => {
    expect(saiu()).toContain("Cartas 18:30");
  });

  it("põe as tardes da semana numa faixa própria, depois de todas as manhãs", () => {
    const gruta: SaidaEscala = { ...salao, local: "Gruta da Ilha" };
    const e = escalaDe();
    e.semanas[0][3].saidas = [gruta];
    const t = saiu(e);
    expect(t.indexOf("Gruta da Ilha")).toBeLessThan(t.indexOf("Campinho"));
  });

  it("semana sem saída à tarde não ganha a faixa da tarde", () => {
    const e = escalaDe();
    e.semanas[0][2].saidas = [salao];
    expect(saiu(e)).not.toContain("tarde");
  });

  it("mostra 'tarde' só na saída da tarde", () => {
    expect(saiu().filter((t) => t === "tarde")).toHaveLength(1);
  });

  it("rotula os territórios uma vez, no singular ou no plural", () => {
    const t = saiu();
    expect(t).toContain("Territórios 6 · 12");
    expect(t).toContain("Território 23");
  });

  it("não deixa uma letra sozinha na última linha do ponto de encontro", () => {
    const rua: SaidaEscala = { ...salao, local: "Campinho Rua A" };
    const e = escalaDe();
    e.semanas[0][3].saidas = [rua];
    expect(saiu(e)).toContain("Campinho Rua\u00a0A");
  });

  it("não desenha o dia emprestado de outro mês", () => {
    const t = saiu();
    expect(t).not.toContain("29");
    expect(t).toContain("1");
  });

  it("só desenha os avisos quando há texto", () => {
    expect(saiu().join(" ")).not.toContain("Avisos do mês");
    expect(saiu(escalaDe({ aviso: "Levar convites" })).join(" ")).toContain("Avisos do mês");
  });
});
