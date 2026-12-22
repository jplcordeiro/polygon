// @vitest-environment node
import { describe, it, expect, beforeAll } from "vitest";
import {
  escalaDaSemana,
  escalaDosDomingos,
  type EscalaDomingos,
  type EscalaSemana,
  type SaidaEscala,
  type Tipografia,
} from "../lib/escala";
import type { Saida } from "../lib/types";
import { semLetraSozinha } from "./estilo";

const RAIZ = new URL("../../", import.meta.url).pathname.replace(/\/$/, "");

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
const MESES = [
  ["agosto/2026 (6 semanas)", AGOSTO],
  ["setembro/2026 (5 semanas)", SETEMBRO],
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

function saidasDoMes(m: { ano: number; mes: number }, porDia: (diaDaSemana: number) => number) {
  const saidas: Saida[] = [];
  for (let dia = 1; dia <= 31; dia++) {
    const d = new Date(m.ano, m.mes - 1, dia);
    if (d.getMonth() !== m.mes - 1) break;
    const data = `${m.ano}-${String(m.mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
    const quantas = porDia(d.getDay());
    for (let k = 0; k < quantas; k++) {
      saidas.push({
        id: `s-${data}-${k}`,
        data,
        periodo: k === 0 || d.getDay() === 0 ? "manha" : "tarde",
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

const semana = (m: { ano: number; mes: number }, porDia: (d: number) => number) =>
  escalaDaSemana(m, saidasDoMes(m, porDia), TERRITORIOS, PUBLICADORES, "Todos os domingos temos quatro saídas.", "2026-07-29");
const domingos = (m: { ano: number; mes: number }, porDia: (d: number) => number) =>
  escalaDosDomingos(m, saidasDoMes(m, porDia), TERRITORIOS, PUBLICADORES, "Todos os domingos temos quatro saídas.", "2026-07-29");

async function analisar(documento: React.ReactElement) {
  const { renderToBuffer } = await import("@react-pdf/renderer");
  const buf = await renderToBuffer(documento as Parameters<typeof renderToBuffer>[0]);
  const bruto = buf.toString("latin1");
  return {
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
async function gerarDomingos(e: EscalaDomingos) {
  const { EscalaDomingosPdf } = await import("./EscalaDomingosPdf");
  return analisar(<EscalaDomingosPdf escala={e} />);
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
      [s.dirigente, s.dirigente === "a definir" ? ITALICO : NORMAL, tipo.dirigente],
      [s.territorios.length ? rotuloTerritorios(s.territorios) : null, NEGRITO, tipo.territorio],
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

  it("os domingos embutem só as fontes Atkinson", async () => {
    const { fontes } = await gerarDomingos(domingos(AGOSTO, (d) => (d === 0 ? 4 : 0)));
    expect(fontes.length).toBeGreaterThan(0);
    expect(fontes.every((f) => f.startsWith("AtkinsonHyperlegible"))).toBe(true);
  }, 20000);
});

const DENSIDADES = [
  ["uma saída por dia", () => 1],
  ["domingos com 4", (d: number) => (d === 0 ? 4 : 1)],
  ["domingos com 6", (d: number) => (d === 0 ? 6 : 1)],
  ["2 saídas todo dia", () => 2],
  ["3 saídas todo dia", () => 3],
] as const;

describe.each(MESES)("cada tabela é uma página só: %s", (_nome, mes) => {
  it.each(DENSIDADES)("semana, %s", async (_d, porDia) => {
    expect((await gerarSemana(semana(mes, porDia))).paginas).toBe(1);
  }, 20000);

  it.each(DENSIDADES)("domingos, %s", async (_d, porDia) => {
    expect((await gerarDomingos(domingos(mes, porDia))).paginas).toBe(1);
  }, 20000);
});

describe("nenhuma palavra estoura a coluna", () => {
  it("na semana", async () => {
    const { colunaUtilSemana } = await import("./estilo");
    const e = semana(AGOSTO, () => 3);
    const saidas = e.semanas.flat().flatMap((d) => d.saidas);
    expect(await estouros(saidas, e.tipografia, colunaUtilSemana, ITALICO)).toEqual([]);
  });

  it.each([5, 6])("nos domingos, com %i saídas lado a lado", async (quantas) => {
    const { colunaUtilDomingos } = await import("./estilo");
    const e = domingos(AGOSTO, (d) => (d === 0 ? quantas : 0));
    expect(e.colunas).toBe(quantas);
    const saidas = e.domingos.flatMap((d) => d.saidas).filter((s) => s !== null);
    expect(await estouros(saidas, e.tipografia, colunaUtilDomingos(e.colunas), NORMAL)).toEqual(
      [],
    );
  });

  it("nos domingos, com 4 saídas lado a lado", async () => {
    const { colunaUtilDomingos } = await import("./estilo");
    const e = domingos(AGOSTO, (d) => (d === 0 ? 4 : 0));
    expect(e.colunas).toBe(4);
    const saidas = e.domingos.flatMap((d) => d.saidas).filter((s) => s !== null);
    expect(await estouros(saidas, e.tipografia, colunaUtilDomingos(e.colunas), NORMAL)).toEqual(
      [],
    );
  });
});
