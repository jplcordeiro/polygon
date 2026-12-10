import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  ErroImportacao,
  lerEscala,
  associarDirigente,
  associarLinhas,
  associarTerritorios,
  normalizar,
  type LeituraEscala,
  type LinhaLida,
} from "./importacao";
import type { Publicador, Saida, Territorio } from "./types";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("./supabase", () => ({ supabase: { functions: { invoke } } }));

const pub = (id: string, nome: string): Publicador => ({
  id,
  nome,
  telefone: null,
  created_at: "",
});

const publicadores = [
  pub("jose", "José Ribeiro"),
  pub("kleber", "Kleber Souza"),
  pub("ana-l", "Ana Lima"),
  pub("ana-c", "Ana Costa"),
];

const terr = (id: string, numero: string): Territorio => ({
  id,
  numero,
  nome: null,
  limites: null,
  ativo: true,
  created_at: "",
});

const territorios = [terr("t6", "6"), terr("t12", "12")];

const setembro = { ano: 2026, mes: 9 };

function linha(parcial: Partial<LinhaLida> = {}): LinhaLida {
  return {
    quando: { tipo: "dia", dia: 6 },
    local: "Salão do Reino",
    dirigente: "José Ribeiro",
    territorios: ["6"],
    grupo: null,
    cartas: false,
    ...parcial,
  };
}

function leitura(linhas: LinhaLida[], mesLido: string | null = null): LeituraEscala {
  return { mesLido, linhas };
}

function saida(parcial: Partial<Saida>): Saida {
  return {
    id: "existente",
    data: "2026-09-06",
    periodo: "manha",
    local: null,
    publicador_id: null,
    observacao: null,
    created_at: "",
    territorio_ids: [],
    ...parcial,
  };
}

describe("normalizar", () => {
  it("tira acentos, caixa e espaços sobrando", () => {
    expect(normalizar("  JOSÉ   Ribeiro ")).toBe("jose ribeiro");
  });
});

describe("associarDirigente", () => {
  it("associa o nome exato sem aviso", () => {
    expect(associarDirigente("José Ribeiro", publicadores)).toEqual({
      publicador_id: "jose",
      aviso: null,
    });
  });

  it("ignora acento e caixa no nome exato", () => {
    expect(associarDirigente("JOSE RIBEIRO", publicadores)).toEqual({
      publicador_id: "jose",
      aviso: null,
    });
  });

  it("associa abreviação única com aviso de aproximado", () => {
    const r = associarDirigente("Jose R.", publicadores);
    expect(r.publicador_id).toBe("jose");
    expect(r.aviso?.tipo).toBe("dirigente-aproximado");
  });

  it("associa primeiro nome único com aviso de aproximado", () => {
    const r = associarDirigente("Kleber", publicadores);
    expect(r.publicador_id).toBe("kleber");
    expect(r.aviso?.tipo).toBe("dirigente-aproximado");
  });

  it("não associa nome ambíguo", () => {
    const r = associarDirigente("Ana", publicadores);
    expect(r.publicador_id).toBeNull();
    expect(r.aviso?.tipo).toBe("dirigente-nao-encontrado");
  });

  it("não associa nome ausente do cadastro", () => {
    const r = associarDirigente("Pedro", publicadores);
    expect(r.publicador_id).toBeNull();
    expect(r.aviso?.tipo).toBe("dirigente-nao-encontrado");
  });

  it("dirigente vazio fica a definir, sem aviso", () => {
    expect(associarDirigente(null, publicadores)).toEqual({ publicador_id: null, aviso: null });
    expect(associarDirigente("  ", publicadores)).toEqual({ publicador_id: null, aviso: null });
  });
});

describe("associarTerritorios", () => {
  it("associa por número ignorando zeros à esquerda e avisa os ausentes", () => {
    const r = associarTerritorios(["06", "12", "99"], territorios);
    expect(r.territorio_ids).toEqual(["t6", "t12"]);
    expect(r.avisos).toHaveLength(1);
    expect(r.avisos[0].tipo).toBe("territorio-nao-encontrado");
    expect(r.avisos[0].texto).toContain("99");
  });
});

describe("associarLinhas", () => {
  const associar = (l: LeituraEscala, existentes: Saida[] = []) =>
    associarLinhas(l, setembro, publicadores, territorios, existentes);

  it("linha de um dia vira uma saída da manhã, marcada", () => {
    const [r, ...resto] = associar(leitura([linha()]));
    expect(resto).toHaveLength(0);
    expect(r).toMatchObject({
      data: "2026-09-06",
      periodo: "manha",
      local: "Salão do Reino",
      publicador_id: "jose",
      territorio_ids: ["t6"],
      grupo: null,
      marcada: true,
      avisos: [],
    });
  });

  it("linha semanal vira uma saída da tarde em cada ocorrência do dia no mês", () => {
    const r = associar(
      leitura([linha({ quando: { tipo: "semanal", diaSemana: 2 }, dirigente: "Kleber Souza" })]),
    );
    expect(r.map((l) => l.data)).toEqual([
      "2026-09-01",
      "2026-09-08",
      "2026-09-15",
      "2026-09-22",
      "2026-09-29",
    ]);
    expect(new Set(r.map((l) => l.periodo))).toEqual(new Set(["tarde"]));
    expect(new Set(r.map((l) => l.grupo)).size).toBe(1);
    expect(r[0].grupo).not.toBeNull();
    expect(new Set(r.map((l) => l.publicador_id))).toEqual(new Set(["kleber"]));
  });

  it("monta a observação com cartas e grupo", () => {
    const obs = (cartas: boolean, grupo: string | null) =>
      associar(leitura([linha({ cartas, grupo })]))[0].observacao;
    expect(obs(true, "Grupo 2")).toBe("Cartas 18:30 · Grupo 2");
    expect(obs(true, null)).toBe("Cartas 18:30");
    expect(obs(false, "Grupo 2")).toBe("Grupo 2");
    expect(obs(false, null)).toBeNull();
  });

  it("desmarca a data que já existe no mês e mantém as outras", () => {
    const r = associar(
      leitura([linha({ quando: { tipo: "semanal", diaSemana: 2 }, local: " casa da ana " })]),
      [saida({ data: "2026-09-08", periodo: "tarde", local: "Casa da Ana" })],
    );
    const dia8 = r.find((l) => l.data === "2026-09-08")!;
    expect(dia8.marcada).toBe(false);
    expect(dia8.avisos.map((a) => a.tipo)).toContain("ja-existe");
    expect(r.filter((l) => l.marcada)).toHaveLength(4);
  });

  it("reimportar o mesmo mês não deixa nada marcado", () => {
    const l = leitura([
      linha(),
      linha({ quando: { tipo: "semanal", diaSemana: 4 }, local: "Praça" }),
    ]);
    const primeira = associar(l);
    const existentes = primeira.map((p) =>
      saida({ data: p.data, periodo: p.periodo, local: p.local }),
    );
    expect(associar(l, existentes).some((p) => p.marcada)).toBe(false);
  });

  it("duas linhas lidas iguais: a segunda sai desmarcada", () => {
    const [a, b] = associar(leitura([linha(), linha()]));
    expect(a.marcada).toBe(true);
    expect(b.marcada).toBe(false);
    expect(b.avisos.map((x) => x.tipo)).toContain("ja-existe");
  });

  it("dia que não existe no mês sai desmarcado com aviso", () => {
    const [r] = associar(leitura([linha({ quando: { tipo: "dia", dia: 31 } })]));
    expect(r.marcada).toBe(false);
    expect(r.avisos.map((a) => a.tipo)).toContain("data-invalida");
  });

  it("guarda o texto lido para mostrar na conferência", () => {
    const [r] = associar(leitura([linha({ dirigente: "Pedro", territorios: ["99"] })]));
    expect(r.lido).toEqual({ dirigente: "Pedro", territorios: ["99"] });
    expect(r.avisos.map((a) => a.tipo)).toEqual([
      "dirigente-nao-encontrado",
      "territorio-nao-encontrado",
    ]);
  });

  it("ordena por data e põe a manhã antes da tarde", () => {
    const r = associar(
      leitura([
        linha({ quando: { tipo: "semanal", diaSemana: 2 }, local: "Praça" }),
        linha({ quando: { tipo: "dia", dia: 8 } }),
      ]),
    );
    const dia8 = r.filter((l) => l.data === "2026-09-08").map((l) => l.periodo);
    expect(dia8).toEqual(["manha", "tarde"]);
    expect(r[0].data).toBe("2026-09-01");
  });
});

describe("lerEscala", () => {
  beforeEach(() => invoke.mockReset());

  const pdf = (conteudo: BlobPart, tamanho?: number) =>
    new File([tamanho ? new Uint8Array(tamanho) : conteudo], "escala.pdf", {
      type: "application/pdf",
    });

  it("recusa PDF acima de 10 MB sem chamar a função", async () => {
    const erro = await lerEscala(pdf("", 11 * 1024 * 1024), setembro).catch((e) => e);
    expect(erro).toBeInstanceOf(ErroImportacao);
    expect(erro.message).toContain("10 MB");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("recusa arquivo que não é imagem nem PDF", async () => {
    const txt = new File(["oi"], "escala.txt", { type: "text/plain" });
    const erro = await lerEscala(txt, setembro).catch((e) => e);
    expect(erro).toBeInstanceOf(ErroImportacao);
    expect(erro.message).toBe("Envie uma imagem ou um PDF.");
  });

  it("envia o PDF em base64 com o mês e devolve a leitura", async () => {
    const resposta: LeituraEscala = { mesLido: null, linhas: [linha()] };
    invoke.mockResolvedValue({ data: resposta, error: null });
    await expect(lerEscala(pdf("%PDF-1"), setembro)).resolves.toEqual(resposta);
    expect(invoke).toHaveBeenCalledWith("ler-escala", {
      body: { arquivo: btoa("%PDF-1"), tipo: "application/pdf", ano: 2026, mes: 9 },
    });
  });

  it("usa a mensagem de erro que a função devolve", async () => {
    invoke.mockResolvedValue({
      data: null,
      error: { context: new Response(JSON.stringify({ erro: "Só administradores." })) },
    });
    const erro = await lerEscala(pdf("%PDF-1"), setembro).catch((e) => e);
    expect(erro).toBeInstanceOf(ErroImportacao);
    expect(erro.message).toBe("Só administradores.");
  });

  it("sem mensagem da função, usa uma mensagem genérica", async () => {
    invoke.mockResolvedValue({ data: null, error: new Error("Failed to fetch") });
    const erro = await lerEscala(pdf("%PDF-1"), setembro).catch((e) => e);
    expect(erro).toBeInstanceOf(ErroImportacao);
    expect(erro.message).toBe("Não foi possível ler a escala. Tente novamente.");
  });
});
