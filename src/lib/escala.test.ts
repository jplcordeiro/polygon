import { describe, it, expect } from "vitest";
import { escalaDaSemana, escalaDosDomingos } from "./escala";
import type { Publicador, Saida, Territorio } from "./types";

const julho = { ano: 2026, mes: 7 };

const territorios: Territorio[] = [
  { id: "t1", numero: "6", nome: "Centro", limites: null, ativo: true, created_at: "" },
  { id: "t2", numero: "12", nome: "Vila Nova", limites: null, ativo: true, created_at: "" },
];

const publicadores: Publicador[] = [
  { id: "p1", nome: "Kleber", telefone: null, created_at: "" },
];

function saida(over: Partial<Saida> & { data: string }): Saida {
  return {
    id: `s-${over.data}-${over.periodo ?? "manha"}`,
    periodo: "manha",
    local: "Salão do Reino",
    publicador_id: "p1",
    observacao: null,
    created_at: "2026-06-01T00:00:00Z",
    territorio_ids: [],
    ...over,
  };
}

const novembro = { ano: 2026, mes: 11 };
const dezembro = { ano: 2026, mes: 12 };

const semana = (saidas: Saida[], m = julho) =>
  escalaDaSemana(m, saidas, territorios, publicadores, "", "2026-07-29");
const domingos = (saidas: Saida[], m = dezembro) =>
  escalaDosDomingos(m, saidas, territorios, publicadores, "", "2026-07-29");
const dia = (e: ReturnType<typeof semana>, data: string) =>
  e.semanas.flat().find((d) => d.data === data);

describe("escalaDaSemana", () => {
  it("monta semanas de segunda a sábado, sem domingo", () => {
    const e = semana([]);

    expect(e.semanas.length).toBeGreaterThanOrEqual(4);
    for (const s of e.semanas) {
      expect(s).toHaveLength(6);
      expect(s.map((d) => d.diaDaSemana)).toEqual([1, 2, 3, 4, 5, 6]);
    }
  });

  it("não traz a semana que fica toda fora do mês", () => {
    const e = semana([], novembro);

    expect(e.semanas[0][0].data).toBe("2026-11-02");
    expect(e.semanas.flat().every((d) => d.data.startsWith("2026-11") || !d.doMes)).toBe(true);
    expect(e.semanas.every((s) => s.some((d) => d.doMes))).toBe(true);
  });

  it("preenche título, aviso aparado e data de geração", () => {
    const e = escalaDaSemana(julho, [], territorios, publicadores, "  Levar convites  ", "2026-07-29");

    expect(e.titulo).toBe("Julho 2026");
    expect(e.geradoEm).toBe("29/07/2026");
    expect(e.aviso).toBe("Levar convites");
  });

  it("resolve dirigente e números de território", () => {
    const e = semana([saida({ data: "2026-07-06", territorio_ids: ["t2", "t1"] })]);

    expect(dia(e, "2026-07-06")?.saidas[0]).toEqual({
      periodo: "manha",
      local: "Salão do Reino",
      dirigente: "Kleber",
      territorios: ["12", "6"],
      observacao: null,
    });
  });

  it("chama de 'a definir' a saída sem dirigente", () => {
    const e = semana([saida({ data: "2026-07-06", publicador_id: null })]);
    expect(dia(e, "2026-07-06")?.saidas[0].dirigente).toBe("a definir");
  });

  it("ignora território que não existe mais", () => {
    const e = semana([saida({ data: "2026-07-06", territorio_ids: ["t1", "sumiu"] })]);
    expect(dia(e, "2026-07-06")?.saidas[0].territorios).toEqual(["6"]);
  });

  it("deixa vazio o dia emprestado de outro mês, mesmo havendo saída nele", () => {
    const e = semana([saida({ data: "2026-08-01" })]);

    expect(dia(e, "2026-08-01")?.doMes).toBe(false);
    expect(dia(e, "2026-08-01")?.saidas).toEqual([]);
  });

  it("ordena as saídas do dia com a manhã antes da tarde", () => {
    const e = semana([
      saida({ data: "2026-07-06", periodo: "tarde", local: "Campinho" }),
      saida({ data: "2026-07-06", periodo: "manha", local: "Salão do Reino" }),
    ]);

    expect(dia(e, "2026-07-06")?.saidas.map((s) => s.periodo)).toEqual(["manha", "tarde"]);
  });

  it("mostra a observação mesmo num dia com duas saídas", () => {
    const e = semana([
      saida({ data: "2026-07-06", periodo: "manha", observacao: "Cartas 18:30" }),
      saida({ data: "2026-07-06", periodo: "tarde", observacao: "Condomínio" }),
    ]);

    expect(dia(e, "2026-07-06")?.saidas.map((s) => s.observacao)).toEqual([
      "Cartas 18:30",
      "Condomínio",
    ]);
  });

  it("não leva as saídas de domingo para a tabela da semana", () => {
    const e = semana([saida({ data: "2026-07-05" })]);
    expect(dia(e, "2026-07-05")).toBeUndefined();
  });
});

describe("escalaDosDomingos", () => {
  it("tem uma linha por domingo do mês", () => {
    expect(domingos([]).domingos.map((d) => d.data)).toEqual([
      "2026-12-06",
      "2026-12-13",
      "2026-12-20",
      "2026-12-27",
    ]);
  });

  it("numera o dia de cada domingo", () => {
    expect(domingos([]).domingos.map((d) => d.dia)).toEqual([6, 13, 20, 27]);
  });

  it("tem tantas colunas quanto o domingo mais cheio, e completa os outros com vazio", () => {
    const e = domingos([
      saida({ data: "2026-12-06", local: "Campo Rua A", created_at: "2026-11-01T00:00:01Z" }),
      saida({ data: "2026-12-06", local: "Casa da Zezé", created_at: "2026-11-01T00:00:02Z" }),
      saida({ data: "2026-12-06", local: "Crepe Cevada", created_at: "2026-11-01T00:00:03Z" }),
      saida({ data: "2026-12-06", local: "Salão do Reino", created_at: "2026-11-01T00:00:04Z" }),
      saida({ data: "2026-12-13", local: "Casa Emanoel" }),
    ]);

    expect(e.colunas).toBe(4);
    expect(e.domingos[0].saidas.map((s) => s?.local)).toEqual([
      "Campo Rua A",
      "Casa da Zezé",
      "Crepe Cevada",
      "Salão do Reino",
    ]);
    expect(e.domingos[1].saidas.map((s) => s?.local ?? null)).toEqual([
      "Casa Emanoel",
      null,
      null,
      null,
    ]);
  });

  it("mês sem saída de domingo tem uma coluna vazia", () => {
    const e = domingos([saida({ data: "2026-12-07" })]);

    expect(e.colunas).toBe(1);
    expect(e.domingos.every((d) => d.saidas.length === 1 && d.saidas[0] === null)).toBe(true);
  });

  it("leva os grupos, que moram na observação, intactos", () => {
    const e = domingos([saida({ data: "2026-12-06", observacao: "Esperança · Tubiacanga" })]);
    expect(e.domingos[0].saidas[0]?.observacao).toBe("Esperança · Tubiacanga");
  });

  it("ignora saída de outro mês", () => {
    const e = domingos([saida({ data: "2026-11-29" })]);
    expect(e.domingos.every((d) => d.saidas[0] === null)).toBe(true);
  });

  it("preenche título, aviso aparado e data de geração", () => {
    const e = escalaDosDomingos(dezembro, [], territorios, publicadores, "  Aviso  ", "2026-12-01");

    expect(e.titulo).toBe("Dezembro 2026");
    expect(e.geradoEm).toBe("01/12/2026");
    expect(e.aviso).toBe("Aviso");
  });
});

describe("corte de texto", () => {
  it("encurta ponto de encontro absurdamente comprido", () => {
    const e = semana([
      saida({
        data: "2026-07-06",
        local:
          "Salão do Reino da Congregação Central, ao lado da praça principal do bairro",
      }),
    ]);

    const local = dia(e, "2026-07-06")!.saidas[0].local!;
    expect(local.length).toBeLessThanOrEqual(e.tipografia.letrasDoLocal);
    expect(local.endsWith("…")).toBe(true);
  });

  it("não mexe no que já cabe", () => {
    const e = semana([saida({ data: "2026-07-06", local: "Salão" })]);
    expect(dia(e, "2026-07-06")!.saidas[0].local).toBe("Salão");
  });
});
