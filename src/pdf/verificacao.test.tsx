// @vitest-environment node
import { describe, it, expect, beforeAll } from "vitest";
import {
  escalaDaSemana,
  escalaDosGrupos,
  type EscalaGrupos,
  type EscalaSemana,
  type SaidaEscala,
  type Tipografia,
} from "../lib/escala";
import { diaDosGrupos } from "../lib/saidas";
import type { Saida } from "../lib/types";
import { semLetraSozinha } from "./estilo";

const RAIZ = decodeURIComponent(new URL("../../", import.meta.url).pathname).replace(/\/$/, "");

beforeAll(async () => {
  const { Font } = await import("@react-pdf/renderer");
  const registrar = Font.register.bind(Font);
  const noDisco = (opcoes: { fonts?: { src: string }[] }) =>
    registrar({
      ...opcoes,
      fonts: opcoes.fonts?.map((f) => ({ ...f, src: `${RAIZ}${f.src}` })),
    } as Parameters<typeof Font.register>[0]);
  Font.register = noDisco as typeof Font.register;
  const { registrarFontes } = await import("./fontes");
  registrarFontes();
});

const AGOSTO = { ano: 2026, mes: 8 };
const SETEMBRO = { ano: 2026, mes: 9 };
const JANEIRO = { ano: 2027, mes: 1 };
const MESES = [
  ["agosto/2026 (6 semanas)", AGOSTO],
  ["setembro/2026 (5 semanas)", SETEMBRO],
  ["janeiro/2027 (grupos no sábado)", JANEIRO],
] as const;

const LOCAIS = [
  "Salão do Reino da Congregação Central",
  "Porta Clube Portuguesa",
  "Congregação A",
];
const GRUPOS = [
  "Esperança · Tubiacanga",
  "Parque Royal · Rua da Praia",
  "Visita do superintendente",
  "Cartas 18:30",
];

type PorDia = (diaDaSemana: number, diaDeGrupos: number) => number;

function saidasDoMes(m: { ano: number; mes: number }, porDia: PorDia) {
  const saidas: Saida[] = [];
  for (let dia = 1; dia <= 31; dia++) {
    const d = new Date(m.ano, m.mes - 1, dia);
    if (d.getMonth() !== m.mes - 1) break;
    const data = `${m.ano}-${String(m.mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
    const quantas = porDia(d.getDay(), diaDosGrupos(m));
    for (let k = 0; k < quantas; k++) {
      saidas.push({
        id: `s-${data}-${k}`,
        data,
        periodo: k === 0 || d.getDay() === diaDosGrupos(m) ? "manha" : "tarde",
        local: LOCAIS[k % LOCAIS.length],
        publicador_id: k === 1 ? null : "p1",
        observacao: GRUPOS[k % GRUPOS.length],
        created_at: `2026-07-01T0${k}:00:00Z`,
        territorio_ids: ["t1", "t2", "t3"],
      });
    }
  }
  return saidas;
}

const TERRITORIOS = ["6", "12", "23"].map((numero, i) => ({
  id: `t${i + 1}`,
  numero,
  nome: null,
  limites: null,
  ativo: true,
  created_at: "",
}));
const PUBLICADORES = [
  { id: "p1", nome: "Kleber Aparecido de Oliveira", telefone: null, created_at: "" },
];

const semana = (m: { ano: number; mes: number }, porDia: PorDia) =>
  escalaDaSemana(m, saidasDoMes(m, porDia), TERRITORIOS, PUBLICADORES, "Todos os domingos temos quatro saídas.");
const grupos = (m: { ano: number; mes: number }, porDia: PorDia) =>
  escalaDosGrupos(m, saidasDoMes(m, porDia), TERRITORIOS, PUBLICADORES, "Todos os domingos temos quatro saídas.");

async function analisar(documento: React.ReactElement) {
  const { renderToBuffer } = await import("@react-pdf/renderer");
  const buf = await renderToBuffer(documento as Parameters<typeof renderToBuffer>[0]);
  const bruto = buf.toString("latin1");
  const [, largura, altura] = /\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/.exec(bruto) ?? [];
  return {
    largura: Number(largura),
    altura: Number(altura),
    paginas: (bruto.match(/\/Type\s*\/Page[^s]/g) ?? []).length,
    fontes: [
      ...new Set(
        [...bruto.matchAll(/\/BaseFont\s*\/[A-Z]{6}\+([\w-]+)/g)].map((m) => m[1]),
      ),
    ],
  };
}

async function gerarSemana(e: EscalaSemana) {
  const { EscalaSemanaPdf } = await import("./EscalaSemanaPdf");
  return analisar(<EscalaSemanaPdf escala={e} />);
}
async function gerarGrupos(e: EscalaGrupos) {
  const { EscalaGruposPdf } = await import("./EscalaGruposPdf");
  return analisar(<EscalaGruposPdf escala={e} />);
}

type Peso = { fontWeight: number; fontStyle?: "italic" };
const NEGRITO: Peso = { fontWeight: 700 };
const NORMAL: Peso = { fontWeight: 400 };
const ITALICO: Peso = { fontWeight: 400, fontStyle: "italic" };

async function larguraDaPalavraMaisLonga(texto: string, peso: Peso, tamanho: number) {
  const { Font } = await import("@react-pdf/renderer");
  const { SANS } = await import("./fontes");
  const fonte = Font.getFont({ fontFamily: SANS, ...peso });
  await fonte.load();
  const desenho = fonte.data as unknown as {
    unitsPerEm: number;
    layout: (s: string) => { advanceWidth: number };
  };
  return Math.max(
    ...texto
      .toUpperCase()
      .split(/[ \t\n]+/)
      .map((palavra) => (desenho.layout(palavra).advanceWidth / desenho.unitsPerEm) * tamanho),
  );
}

const rotuloTerritorios = (ts: string[]) =>
  ts.length === 1 ? `Território ${ts[0]}` : `Territórios ${ts.join(" · ")}`;

async function estouros(
  saidas: SaidaEscala[],
  tipo: Tipografia,
  util: number,
  pesoDaObservacao: Peso,
) {
  const problemas: string[] = [];
  for (const s of saidas) {
    const linhas: [string | null, Peso, number][] = [
      [s.local && semLetraSozinha(s.local), NEGRITO, tipo.local],
      [s.dirigente, NORMAL, tipo.dirigente],
      [s.territorios.length ? rotuloTerritorios(s.territorios) : null, NORMAL, tipo.territorio],
      [s.observacao, pesoDaObservacao, tipo.observacao],
    ];
    for (const [texto, peso, tamanho] of linhas) {
      if (!texto) continue;
      const largura = await larguraDaPalavraMaisLonga(texto, peso, tamanho);
      if (largura > util) problemas.push(`${texto} (${largura.toFixed(1)} > ${util.toFixed(1)})`);
    }
  }
  return problemas;
}

describe("geração real dos PDFs", () => {
  it("a semana embute só as fontes Atkinson — falha se algum src apontar para .woff2", async () => {
    const { fontes } = await gerarSemana(semana(AGOSTO, () => 1));
    expect(fontes.length).toBeGreaterThan(0);
    expect(fontes.every((f) => f.startsWith("AtkinsonHyperlegible"))).toBe(true);
  }, 20000);

  it("os grupos embutem só as fontes Atkinson", async () => {
    const { fontes } = await gerarGrupos(grupos(AGOSTO, (d) => (d === 0 ? 4 : 0)));
    expect(fontes.length).toBeGreaterThan(0);
    expect(fontes.every((f) => f.startsWith("AtkinsonHyperlegible"))).toBe(true);
  }, 20000);
});

const DENSIDADES = [
  ["uma saída por dia", () => 1],
  ["dia dos grupos com 4", (d: number, g: number) => (d === g ? 4 : 1)],
  ["dia dos grupos com 6", (d: number, g: number) => (d === g ? 6 : 1)],
  ["2 saídas todo dia", () => 2],
  ["3 saídas todo dia", () => 3],
] as const;

describe.each(MESES)("cada tabela é uma página só: %s", (_nome, mes) => {
  it.each(DENSIDADES)("semana, %s", async (_d, porDia) => {
    expect((await gerarSemana(semana(mes, porDia))).paginas).toBe(1);
  }, 20000);

  it.each(DENSIDADES)("grupos, %s", async (_d, porDia) => {
    expect((await gerarGrupos(grupos(mes, porDia))).paginas).toBe(1);
  }, 20000);
});

describe("a semana sai deitada", () => {
  const umaPorDiaETresTardes = (d: number, g: number) =>
    d === g ? 4 : [2, 4, 5].includes(d) ? 2 : 1;

  it.each(MESES)("%s", async (_nome, mes) => {
    const saidas = saidasDoMes(mes, umaPorDiaETresTardes).map((s) => ({
      ...s,
      local: s.periodo === "tarde" ? "Porta Clube Portuguesa" : "Salão do Reino",
      observacao: null,
    }));
    const { largura, altura } = await gerarSemana(
      escalaDaSemana(mes, saidas, TERRITORIOS, PUBLICADORES, "Levar convites"),
    );
    expect(largura).toBeGreaterThan(altura);
  }, 20000);
});

describe("o dia dos grupos cabe numa linha só", () => {
  it.each([1, 4, 5, 6])("com %i saídas lado a lado", async (quantas) => {
    const { colunaUtilGrupos, ESPACO_DO_DIA } = await import("./estilo");
    const e = grupos(AGOSTO, (d) => (d === 0 ? quantas : 0));
    const texto = "Domingo\u00a030";
    const largura =
      (await larguraDaPalavraMaisLonga(texto, NEGRITO, e.tipografia.dia)) +
      texto.length * ESPACO_DO_DIA;
    expect(largura).toBeLessThan(colunaUtilGrupos(e.colunas));
  });
});

describe("nenhuma palavra estoura a coluna", () => {
  it("na semana", async () => {
    const { colunaUtilSemana } = await import("./estilo");
    const e = semana(AGOSTO, () => 3);
    const saidas = e.semanas.flat().flatMap((d) => d.saidas);
    expect(await estouros(saidas, e.tipografia, colunaUtilSemana, ITALICO)).toEqual([]);
  });

  it("na semana, com a observação que junta palavras com barra", async () => {
    const { colunaUtilSemana } = await import("./estilo");
    const observacao = "Cartas e Testemunho Público/Carrinhos e Display";
    const [saida] = saidasDoMes(JANEIRO, () => 1);
    const e = escalaDaSemana(JANEIRO, [{ ...saida, data: "2027-01-05", observacao }], TERRITORIOS, PUBLICADORES, "");
    const saidas = e.semanas.flat().flatMap((d) => d.saidas);
    expect(saidas.map((s) => s.observacao)).toEqual([observacao]);
    expect(await estouros(saidas, e.tipografia, colunaUtilSemana, ITALICO)).toEqual([]);
  });

  it.each([5, 6])("nos grupos, com %i saídas lado a lado", async (quantas) => {
    const { colunaUtilGrupos } = await import("./estilo");
    const e = grupos(AGOSTO, (d) => (d === 0 ? quantas : 0));
    expect(e.colunas).toBe(quantas);
    const saidas = e.dias.flatMap((d) => d.saidas).filter((s) => s !== null);
    expect(await estouros(saidas, e.tipografia, colunaUtilGrupos(e.colunas), NEGRITO)).toEqual(
      [],
    );
  });

  it("nos grupos, com 4 saídas lado a lado", async () => {
    const { colunaUtilGrupos } = await import("./estilo");
    const e = grupos(AGOSTO, (d) => (d === 0 ? 4 : 0));
    expect(e.colunas).toBe(4);
    const saidas = e.dias.flatMap((d) => d.saidas).filter((s) => s !== null);
    expect(await estouros(saidas, e.tipografia, colunaUtilGrupos(e.colunas), NEGRITO)).toEqual(
      [],
    );
  });
});
