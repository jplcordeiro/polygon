import { describe, it, expect, vi, afterEach } from "vitest";
import {
  listMarcas,
  listParadas,
  historicoDaQuadra,
  marcasDaRodada,
  paradasDaRodada,
  paradaAtualDe,
  quadrasFeitasDe,
  progressoDe,
  bloqueioDeParada,
  substituidasPor,
  pararEm,
  limparParada,
  limparParadasDaQuadra,
} from "./quadras";
import type { Marca, Parada } from "./quadras";
import type { EmRodada } from "./rodadas";
import type { Publicador } from "./types";
import { LINHAS_POR_PAGINA } from "./supabase";

const linhas: Record<string, unknown[]> = {
  quadra_feita: [],
  saida: [],
  ponto_parada: [],
};
const selects: string[] = [];
const escritas: { tabela: string; op: string; filtros: [string, string, unknown][]; valor?: unknown }[] = [];
const faixas: Record<string, [number, number][]> = {};
const ordens: Record<string, string[]> = {};
let insertFalha = false;
let deleteFalha = false;

afterEach(() => {
  insertFalha = false;
  deleteFalha = false;
});

vi.mock("./supabase", async (orig) => {
  const actual = await (orig() as Promise<Record<string, unknown>>);
  return {
    ...actual,
    supabase: {
      from: (tabela: string) => ({
        select: (colunas: string) => {
          selects.push(`${tabela}: ${colunas}`);
          const resposta = Promise.resolve({
            data: linhas[tabela],
            error: null,
          });
          ordens[tabela] = [];
          const consulta = {
            order: (coluna: string) => (ordens[tabela].push(coluna), consulta),
            range: (de: number, ate: number) => {
              (faixas[tabela] ??= []).push([de, ate]);
              return resposta;
            },
            then: resposta.then.bind(resposta),
          };
          return consulta;
        },
        delete: () => {
          const registro = { tabela, op: "delete", filtros: [] as [string, string, unknown][] };
          escritas.push(registro);
          const resposta = Promise.resolve({ error: deleteFalha ? new Error("rede") : null });
          const consulta = {
            eq: (col: string, v: unknown) => (registro.filtros.push(["eq", col, v]), consulta),
            in: (col: string, v: unknown) => (registro.filtros.push(["in", col, v]), consulta),
            then: resposta.then.bind(resposta),
          };
          return consulta;
        },
        insert: (valor: Record<string, unknown>) => {
          escritas.push({ tabela, op: "insert", filtros: [], valor });
          return {
            select: () => ({
              single: () =>
                Promise.resolve(
                  insertFalha
                    ? { data: null, error: new Error("rede") }
                    : {
                        data: { ...valor, id: "novo", created_at: "2026-07-12T10:00:00Z" },
                        error: null,
                      },
                ),
            }),
          };
        },
      }),
    },
  };
});

function quadrado(lng: number, lat: number): GeoJSON.Polygon {
  return {
    type: "Polygon",
    coordinates: [
      [
        [lng, lat],
        [lng + 1, lat],
        [lng + 1, lat + 1],
        [lng, lat],
      ],
    ],
  };
}

function territorio(ids: string[], inicio: string | null = null): EmRodada {
  return {
    id: "t1",
    numero: "6",
    nome: null,
    limites: {
      type: "FeatureCollection",
      features: ids.map((id, i) => ({
        type: "Feature",
        properties: { id },
        geometry: quadrado(-46 + i, -23),
      })),
    },
    ativo: true,
    inicio,
    created_at: "",
  };
}

const marca = (quadra_id: string, data: string, saida_id = "s1"): Marca => ({
  saida_id,
  territorio_id: "t1",
  quadra_id,
  data,
  local: null,
  publicador_id: null,
});

let proximoPino = 0;
const parada = (quadra_id: string, data: string, saida_id = "s1"): Parada => ({
  id: `p${++proximoPino}`,
  observacao: null,
  created_at: `${data}T10:00:${String(proximoPino % 60).padStart(2, "0")}Z`,
  saida_id,
  territorio_id: "t1",
  quadra_id,
  lng: -46,
  lat: -23,
  data,
  local: null,
  publicador_id: null,
});

describe("listMarcas", () => {
  it("não pede embed de saida: quadra_feita só tem FK para saida_territorio", async () => {
    linhas.quadra_feita = [];
    linhas.saida = [];
    selects.length = 0;

    await listMarcas();

    const pedido = selects.find((s) => s.startsWith("quadra_feita:")) ?? "";
    expect(pedido).not.toMatch(/saida\s*\(/);
  });

  it("pagina quadra_feita para não parar no teto de linhas do PostgREST", async () => {
    linhas.quadra_feita = [];
    linhas.saida = [];
    faixas.quadra_feita = [];

    await listMarcas();

    expect(faixas.quadra_feita).toEqual([[0, LINHAS_POR_PAGINA - 1]]);
  });

  it("traz data, local e dirigente de cada marca a partir da saída dela", async () => {
    linhas.quadra_feita = [{ saida_id: "s1", territorio_id: "t1", quadra_id: "qa" }];
    linhas.saida = [
      { id: "s1", data: "2026-07-12", local: "Gruta da Ilha", publicador_id: "p1" },
    ];

    expect(await listMarcas()).toEqual([
      {
        saida_id: "s1",
        territorio_id: "t1",
        quadra_id: "qa",
        data: "2026-07-12",
        local: "Gruta da Ilha",
        publicador_id: "p1",
      },
    ]);
  });

  it("descarta a marca cuja saída sumiu, em vez de inventar uma data", async () => {
    linhas.quadra_feita = [{ saida_id: "sumiu", territorio_id: "t1", quadra_id: "qa" }];
    linhas.saida = [
      { id: "s1", data: "2026-07-12", local: null, publicador_id: null },
    ];

    expect(await listMarcas()).toEqual([]);
  });
});

describe("historicoDaQuadra", () => {
  const publicadores: Publicador[] = [
    { id: "p1", nome: "Kleber", telefone: null, created_at: "" },
  ];
  const passagem = (data: string, saida_id: string, publicador_id: string | null) => ({
    ...marca("qa", data, saida_id),
    local: "Gruta da Ilha",
    publicador_id,
  });

  it("lista as passagens da mais recente para a mais antiga", () => {
    const marcas = [
      passagem("2026-06-21", "s0", "p1"),
      passagem("2026-07-12", "s1", null),
    ];
    expect(historicoDaQuadra("t1", "qa", marcas, publicadores)).toEqual([
      { data: "2026-07-12", local: "Gruta da Ilha", dirigente: null },
      { data: "2026-06-21", local: "Gruta da Ilha", dirigente: "Kleber" },
    ]);
  });

  it("atravessa rodadas: mostra também o que veio antes da linha de corte", () => {
    const marcas = [passagem("2026-01-10", "s0", "p1"), passagem("2026-07-12", "s1", "p1")];
    expect(historicoDaQuadra("t1", "qa", marcas, publicadores)).toHaveLength(2);
  });

  it("ignora as marcas de outra quadra e de outro território", () => {
    const marcas = [
      passagem("2026-07-12", "s1", "p1"),
      { ...marca("qb", "2026-07-12", "s1"), local: null, publicador_id: null },
      {
        ...marca("qa", "2026-07-12", "s1"),
        territorio_id: "t2",
        local: null,
        publicador_id: null,
      },
    ];
    expect(historicoDaQuadra("t1", "qa", marcas, publicadores)).toHaveLength(1);
  });

  it("é vazio para uma quadra que nunca foi feita", () => {
    expect(historicoDaQuadra("t1", "nunca", [], publicadores)).toEqual([]);
  });
});

describe("marcasDaRodada", () => {
  it("conta tudo quando a rodada nunca foi zerada", () => {
    const t = territorio(["a", "b"]);
    const marcas = [marca("a", "2026-01-10"), marca("b", "2026-07-12")];
    expect(marcasDaRodada(t, marcas)).toHaveLength(2);
  });

  it("descarta as marcas anteriores à linha de corte", () => {
    const t = territorio(["a", "b"], "2026-07-01");
    const marcas = [marca("a", "2026-06-28"), marca("b", "2026-07-12")];
    expect(marcasDaRodada(t, marcas).map((m) => m.quadra_id)).toEqual(["b"]);
  });

  it("mantém a marca do próprio dia em que a rodada começou", () => {
    const t = territorio(["a"], "2026-07-12");
    expect(marcasDaRodada(t, [marca("a", "2026-07-12")])).toHaveLength(1);
  });

  it("ignora marcas de outro território", () => {
    const t = territorio(["a"]);
    const deOutro: Marca = { ...marca("a", "2026-07-12"), territorio_id: "t2" };
    expect(marcasDaRodada(t, [deOutro])).toEqual([]);
  });
});

describe("quadrasFeitasDe", () => {
  it("conta uma vez só a quadra trabalhada em duas saídas", () => {
    const t = territorio(["a", "b"]);
    const marcas = [marca("a", "2026-07-12", "s1"), marca("a", "2026-07-15", "s2")];
    expect(quadrasFeitasDe(t, marcas)).toEqual(new Set(["a"]));
  });

  it("descarta a marca órfã de uma quadra que foi apagada do desenho", () => {
    const t = territorio(["a"]);
    const marcas = [marca("a", "2026-07-12"), marca("quadra-apagada", "2026-07-12")];
    expect(quadrasFeitasDe(t, marcas)).toEqual(new Set(["a"]));
  });
});

describe("progressoDe", () => {
  it("mostra as quadras feitas sobre o total do território", () => {
    const t = territorio(["a", "b", "c"]);
    expect(progressoDe(t, [marca("a", "2026-07-12")])).toEqual({
      feitas: 1,
      total: 3,
      emAndamento: 0,
      concluido: false,
    });
  });

  it("é concluído quando todas as quadras foram feitas", () => {
    const t = territorio(["a", "b"]);
    const marcas = [marca("a", "2026-07-12"), marca("b", "2026-07-12")];
    expect(progressoDe(t, marcas)).toEqual({
      feitas: 2,
      total: 2,
      emAndamento: 0,
      concluido: true,
    });
  });

  it("volta a zero depois de a rodada ser zerada, sem apagar as marcas antigas", () => {
    const marcas = [marca("a", "2026-07-12"), marca("b", "2026-07-12")];
    const zerado = territorio(["a", "b"], "2026-07-13");
    expect(progressoDe(zerado, marcas)).toEqual({
      feitas: 0,
      total: 2,
      emAndamento: 0,
      concluido: false,
    });
  });

  it("a quadra órfã não infla o total nem o feito", () => {
    const t = territorio(["a", "b"]);
    const marcas = [marca("a", "2026-07-12"), marca("sumiu", "2026-07-12")];
    expect(progressoDe(t, marcas)).toEqual({
      feitas: 1,
      total: 2,
      emAndamento: 0,
      concluido: false,
    });
  });

  it("território sem limites não tem progresso nem fica concluído", () => {
    const semLimites: EmRodada = { ...territorio([]), limites: null };
    expect(progressoDe(semLimites, [])).toEqual({
      feitas: 0,
      total: 0,
      emAndamento: 0,
      concluido: false,
    });
  });

  it("emAndamento conta quadras, não pinos", () => {
    const t = territorio(["a", "b", "c"]);
    const paradas = [
      parada("b", "2026-07-12"),
      parada("b", "2026-07-12"),
      parada("c", "2026-07-12"),
    ];
    expect(progressoDe(t, [], paradas).emAndamento).toBe(2);
  });

  it("conta como em andamento o pino de uma quadra ainda não feita", () => {
    const t = territorio(["a", "b", "c"]);
    const marcas = [marca("a", "2026-07-12")];
    const paradas = [parada("b", "2026-07-12")];
    expect(progressoDe(t, marcas, paradas)).toEqual({
      feitas: 1,
      total: 3,
      emAndamento: 1,
      concluido: false,
    });
  });
});

describe("listParadas", () => {
  it("lê id, observação e created_at de cada pino", async () => {
    linhas.ponto_parada = [];
    linhas.saida = [];
    selects.length = 0;

    await listParadas();

    expect(selects).toContain(
      "ponto_parada: id, territorio_id, quadra_id, saida_id, lng, lat, observacao, created_at",
    );
  });

  it("ordena ponto_parada por uma chave única, para a paginação não pular nem repetir pinos", async () => {
    linhas.ponto_parada = [];
    linhas.saida = [];

    await listParadas();

    expect(ordens.ponto_parada).toContain("id");
  });

  it("pagina ponto_parada para não parar no teto de linhas do PostgREST", async () => {
    linhas.ponto_parada = [];
    linhas.saida = [];
    faixas.ponto_parada = [];

    await listParadas();

    expect(faixas.ponto_parada).toEqual([[0, LINHAS_POR_PAGINA - 1]]);
  });

  it("traz data, local e dirigente do pino a partir da saída dele", async () => {
    linhas.ponto_parada = [
      {
        id: "p1",
        territorio_id: "t1",
        quadra_id: "qa",
        saida_id: "s1",
        lng: -46.1,
        lat: -23.2,
        observacao: "casa 120",
        created_at: "2026-07-12T10:00:00Z",
      },
    ];
    linhas.saida = [
      { id: "s1", data: "2026-07-12", local: "Gruta da Ilha", publicador_id: "p1" },
    ];

    expect(await listParadas()).toEqual([
      {
        id: "p1",
        observacao: "casa 120",
        created_at: "2026-07-12T10:00:00Z",
        territorio_id: "t1",
        quadra_id: "qa",
        saida_id: "s1",
        lng: -46.1,
        lat: -23.2,
        data: "2026-07-12",
        local: "Gruta da Ilha",
        publicador_id: "p1",
      },
    ]);
  });

  it("descarta o pino cuja saída sumiu, em vez de inventar uma data", async () => {
    linhas.ponto_parada = [
      { territorio_id: "t1", quadra_id: "qa", saida_id: "sumiu", lng: -46, lat: -23 },
    ];
    linhas.saida = [{ id: "s1", data: "2026-07-12", local: null, publicador_id: null }];

    expect(await listParadas()).toEqual([]);
  });
});

describe("paradasDaRodada", () => {
  it("conta tudo quando a rodada nunca foi zerada", () => {
    const t = territorio(["a", "b"]);
    const paradas = [parada("a", "2026-01-10"), parada("b", "2026-07-12")];
    expect(paradasDaRodada(t, paradas)).toHaveLength(2);
  });

  it("descarta os pinos anteriores à linha de corte", () => {
    const t = territorio(["a", "b"], "2026-07-01");
    const paradas = [parada("a", "2026-06-28"), parada("b", "2026-07-12")];
    expect(paradasDaRodada(t, paradas).map((p) => p.quadra_id)).toEqual(["b"]);
  });

  it("ignora pinos de outro território", () => {
    const t = territorio(["a"]);
    const deOutro: Parada = { ...parada("a", "2026-07-12"), territorio_id: "t2" };
    expect(paradasDaRodada(t, [deOutro])).toEqual([]);
  });
});

describe("paradaAtualDe", () => {
  it("dois pinos da mesma saída na mesma quadra contam os dois", () => {
    const t = territorio(["a", "b"]);
    const atual = paradaAtualDe(t, [], [parada("b", "2026-07-12"), parada("b", "2026-07-12")]);
    expect(atual.get("b")).toHaveLength(2);
  });

  it("pinos de duas saídas: só valem os da saída mais recente", () => {
    const t = territorio(["a", "b"]);
    const atual = paradaAtualDe(t, [], [
      parada("b", "2026-07-10", "s1"),
      parada("b", "2026-07-12", "s2"),
      parada("b", "2026-07-12", "s2"),
    ]);
    expect(atual.get("b")?.map((p) => p.saida_id)).toEqual(["s2", "s2"]);
  });

  it("duas saídas no mesmo dia: os pinos se somam", () => {
    const t = territorio(["a", "b"]);
    const atual = paradaAtualDe(t, [], [
      parada("b", "2026-07-12", "s1"),
      parada("b", "2026-07-12", "s2"),
    ]);
    expect(atual.get("b")?.map((p) => p.saida_id)).toEqual(["s1", "s2"]);
  });

  it("devolve o pino de uma quadra ainda não feita", () => {
    const t = territorio(["a", "b"]);
    const atual = paradaAtualDe(t, [], [parada("b", "2026-07-12")]);
    expect([...atual.keys()]).toEqual(["b"]);
  });

  it("exclui o pino de uma quadra que já está feita (feita vence)", () => {
    const t = territorio(["a", "b"]);
    const atual = paradaAtualDe(t, [marca("b", "2026-07-12")], [parada("b", "2026-07-12")]);
    expect(atual.get("b")).toBeUndefined();
  });

  it("exclui o pino de uma saída anterior à linha de corte", () => {
    const t = territorio(["a"], "2026-07-01");
    const atual = paradaAtualDe(t, [], [parada("a", "2026-06-28")]);
    expect(atual.size).toBe(0);
  });

  it("exclui o pino de uma quadra que não existe mais no desenho", () => {
    const t = territorio(["a"]);
    const atual = paradaAtualDe(t, [], [parada("sumiu", "2026-07-12")]);
    expect(atual.size).toBe(0);
  });
});

describe("bloqueioDeParada", () => {
  const t = territorio(["a", "b"]);
  const maisNovo = parada("b", "2026-07-12", "s2");

  it("acusa o pino de uma saída posterior na mesma quadra", () => {
    expect(bloqueioDeParada(t, [], [maisNovo], "b", { id: "s1", data: "2026-07-10" })).toBe(
      maisNovo,
    );
  });

  it("não bloqueia a saída do mesmo dia nem uma mais nova", () => {
    expect(bloqueioDeParada(t, [], [maisNovo], "b", { id: "s3", data: "2026-07-12" })).toBeNull();
    expect(bloqueioDeParada(t, [], [maisNovo], "b", { id: "s4", data: "2026-07-15" })).toBeNull();
  });

  it("não bloqueia outra quadra", () => {
    expect(bloqueioDeParada(t, [], [maisNovo], "a", { id: "s1", data: "2026-07-10" })).toBeNull();
  });
});

describe("substituidasPor", () => {
  it("devolve os pinos da quadra vindos de saídas anteriores, e só eles", () => {
    const antigo = parada("b", "2026-07-10", "s1");
    const mesmoDia = parada("b", "2026-07-12", "s2");
    const outraQuadra = parada("a", "2026-07-01", "s1");
    expect(
      substituidasPor([antigo, mesmoDia, outraQuadra], "t1", "b", "2026-07-12"),
    ).toEqual([antigo.id]);
  });
});

describe("escrita de pinos", () => {
  it("pararEm apaga os pinos substituídos e insere o novo com a observação", async () => {
    escritas.length = 0;

    const nova = await pararEm("s2", "t1", "b", -46, -23, "casa 120", ["p-velho"]);

    expect(escritas).toEqual([
      {
        tabela: "ponto_parada",
        op: "insert",
        filtros: [],
        valor: {
          saida_id: "s2",
          territorio_id: "t1",
          quadra_id: "b",
          lng: -46,
          lat: -23,
          observacao: "casa 120",
        },
      },
      { tabela: "ponto_parada", op: "delete", filtros: [["in", "id", ["p-velho"]]] },
    ]);
    expect(nova).toMatchObject({ id: "novo", observacao: "casa 120" });
  });

  it("pararEm não apaga os pinos antigos quando o novo não foi gravado", async () => {
    escritas.length = 0;
    insertFalha = true;

    await expect(pararEm("s2", "t1", "b", -46, -23, null, ["p-velho"])).rejects.toThrow();

    expect(escritas.map((e) => e.op)).toEqual(["insert"]);
  });

  it("pararEm devolve o pino gravado mesmo se a limpeza dos antigos falhar", async () => {
    deleteFalha = true;

    const nova = await pararEm("s2", "t1", "b", -46, -23, null, ["p-velho"]);

    expect(nova).toMatchObject({ id: "novo" });
  });

  it("pararEm sem nada a substituir não apaga nada", async () => {
    escritas.length = 0;
    await pararEm("s2", "t1", "b", -46, -23, null, []);
    expect(escritas.map((e) => e.op)).toEqual(["insert"]);
  });

  it("limparParada apaga pelo id", async () => {
    escritas.length = 0;
    await limparParada("p-1");
    expect(escritas).toEqual([
      { tabela: "ponto_parada", op: "delete", filtros: [["eq", "id", "p-1"]] },
    ]);
  });

  it("limparParadasDaQuadra apaga todos os pinos da quadra", async () => {
    escritas.length = 0;
    await limparParadasDaQuadra("t1", "b");
    expect(escritas).toEqual([
      {
        tabela: "ponto_parada",
        op: "delete",
        filtros: [
          ["eq", "territorio_id", "t1"],
          ["eq", "quadra_id", "b"],
        ],
      },
    ]);
  });
});
