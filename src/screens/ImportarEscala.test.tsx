import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { toast } from "sonner";
import { ImportarEscala } from "./ImportarEscala";
import type { LeituraEscala, LinhaLida } from "../lib/importacao";
import type { Publicador, Saida, Territorio } from "../lib/types";

const { lerEscala, criarSaidas } = vi.hoisted(() => ({
  lerEscala: vi.fn(),
  criarSaidas: vi.fn(),
}));

vi.mock("../lib/importacao", async (orig) => {
  const actual = await (orig() as Promise<Record<string, unknown>>);
  return { ...actual, lerEscala };
});
vi.mock("../lib/saidas", async (orig) => {
  const actual = await (orig() as Promise<Record<string, unknown>>);
  return { ...actual, criarSaidas };
});
vi.mock("../lib/supabase", () => ({ supabase: {} }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const publicadores: Publicador[] = [
  { id: "jose", nome: "José Ribeiro", telefone: null, created_at: "" },
  { id: "kleber", nome: "Kleber Souza", telefone: null, created_at: "" },
];

const territorios: Territorio[] = [
  { id: "t6", numero: "6", nome: null, limites: null, ativo: true, created_at: "" },
  { id: "t12", numero: "12", nome: null, limites: null, ativo: true, created_at: "" },
];

const existentes: Saida[] = [
  {
    id: "s1",
    data: "2026-09-08",
    periodo: "tarde",
    local: "Casa da Ana",
    publicador_id: "kleber",
    observacao: null,
    created_at: "",
    territorio_ids: [],
  },
];

function linha(parcial: Partial<LinhaLida>): LinhaLida {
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

const leituraPadrao: LeituraEscala = {
  mesLido: "Setembro de 2026",
  linhas: [
    linha({}),
    linha({ quando: { tipo: "dia", dia: 13 }, dirigente: "Pedro", territorios: ["12"] }),
    linha({
      quando: { tipo: "semanal", diaSemana: 2 },
      local: "Casa da Ana",
      dirigente: "Kleber Souza",
      territorios: [],
      grupo: "Grupo 2",
    }),
  ],
};

const onFechar = vi.fn();
const onImportado = vi.fn();

function montar() {
  render(
    <ImportarEscala
      aberto
      mes={{ ano: 2026, mes: 9 }}
      publicadores={publicadores}
      territorios={territorios}
      existentes={existentes}
      onFechar={onFechar}
      onImportado={onImportado}
    />,
  );
}

function escolherArquivo() {
  const arquivo = new File(["%PDF-1"], "escala.pdf", { type: "application/pdf" });
  fireEvent.change(screen.getByLabelText("Arquivo da escala"), {
    target: { files: [arquivo] },
  });
}

async function conferir(leitura: LeituraEscala = leituraPadrao) {
  lerEscala.mockResolvedValue(leitura);
  montar();
  escolherArquivo();
  await screen.findByText("Terças à tarde — 5 saídas");
}

beforeEach(() => {
  vi.clearAllMocks();
  criarSaidas.mockResolvedValue(undefined);
});

describe("ImportarEscala", () => {
  it("mostra que está lendo e bloqueia novo envio até a leitura voltar", async () => {
    let resolver: (l: LeituraEscala) => void = () => {};
    lerEscala.mockReturnValue(new Promise((r) => (resolver = r)));
    montar();
    escolherArquivo();
    expect(await screen.findByText("Lendo a escala…")).toBeInTheDocument();
    expect(screen.getByLabelText("Arquivo da escala")).toBeDisabled();
    resolver(leituraPadrao);
    expect(await screen.findByText("Terças à tarde — 5 saídas")).toBeInTheDocument();
  });

  it("mostra o nome lido quando o dirigente não foi encontrado", async () => {
    await conferir();
    expect(screen.getByText('lido: "Pedro"')).toBeInTheDocument();
  });

  it("deixa desmarcada a saída que já existe", async () => {
    await conferir();
    expect(screen.getByRole("checkbox", { name: "ter 08 · tarde" })).not.toBeChecked();
    expect(screen.getByText("já existe")).toBeInTheDocument();
  });

  it("conta só as linhas marcadas no botão de importar", async () => {
    await conferir();
    expect(screen.getByRole("button", { name: "Importar 6" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "dom 06 · manhã" }));
    expect(screen.getByRole("button", { name: "Importar 5" })).toBeInTheDocument();
  });

  it("grava uma saída por linha marcada e avisa no fim", async () => {
    await conferir();
    fireEvent.click(screen.getByRole("button", { name: "Importar 6" }));
    await waitFor(() => expect(onImportado).toHaveBeenCalled());
    expect(criarSaidas).toHaveBeenCalledTimes(6);
    expect(criarSaidas).toHaveBeenCalledWith({
      data: "2026-09-06",
      periodo: "manha",
      local: "Salão do Reino",
      publicador_id: "jose",
      observacao: null,
      territorio_ids: ["t6"],
    });
    expect(criarSaidas).toHaveBeenCalledWith({
      data: "2026-09-01",
      periodo: "tarde",
      local: "Casa da Ana",
      publicador_id: "kleber",
      observacao: "Grupo 2",
      territorio_ids: [],
    });
    expect(toast.success).toHaveBeenCalledWith("6 saídas importadas.");
    expect(onFechar).toHaveBeenCalled();
  });

  it("editar o local de um grupo semanal muda todas as datas do grupo", async () => {
    await conferir();
    fireEvent.change(screen.getByLabelText("Ponto de encontro — Terças à tarde"), {
      target: { value: "Praça" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Importar 6" }));
    await waitFor(() => expect(criarSaidas).toHaveBeenCalledTimes(6));
    const tardes = criarSaidas.mock.calls
      .map(([e]) => e)
      .filter((e) => e.periodo === "tarde");
    expect(tardes).toHaveLength(4);
    expect(tardes.every((e) => e.local === "Praça")).toBe(true);
  });

  it("numa falha, mantém aberto só o que não entrou", async () => {
    criarSaidas
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("falhou"));
    await conferir();
    fireEvent.click(screen.getByRole("button", { name: "Importar 6" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(vi.mocked(toast.error).mock.calls[0][0]).toContain("2 saídas importadas");
    expect(await screen.findByRole("button", { name: "Importar 4" })).toBeInTheDocument();
    expect(onImportado).toHaveBeenCalled();
    expect(onFechar).not.toHaveBeenCalled();
  });

  it("erro na leitura mostra a mensagem e volta para a escolha do arquivo", async () => {
    const { ErroImportacao } = await import("../lib/importacao");
    lerEscala.mockRejectedValue(new ErroImportacao("Só administradores."));
    montar();
    escolherArquivo();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Só administradores."));
    expect(screen.getByLabelText("Arquivo da escala")).toBeEnabled();
  });

  it("depois de um erro, o campo de arquivo é novo para aceitar o mesmo arquivo de novo", async () => {
    const { ErroImportacao } = await import("../lib/importacao");
    lerEscala.mockRejectedValue(new ErroImportacao("Tente outra foto."));
    montar();
    const antes = screen.getByLabelText("Arquivo da escala");
    escolherArquivo();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByLabelText("Arquivo da escala")).toBeEnabled());
    expect(screen.getByLabelText("Arquivo da escala")).not.toBe(antes);
  });

  it("avisa quando a tabela declara outro mês", async () => {
    await conferir({ ...leituraPadrao, mesLido: "Outubro 2026" });
    expect(screen.getByText(/Outubro 2026/)).toBeInTheDocument();
  });
});
