import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { Calendario } from "./Calendario";

const { hojeISO } = vi.hoisted(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 22, 12) });
  const hoje = new Date();
  return {
    hojeISO: `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`,
  };
});

vi.mock("../lib/saidas", async (orig) => {
  const actual = await (orig() as Promise<Record<string, unknown>>);
  return {
    ...actual,
    listSaidas: vi.fn().mockResolvedValue([
      {
        id: "s1",
        data: hojeISO,
        periodo: "manha",
        local: "Gruta da Ilha",
        publicador_id: "p1",
        observacao: null,
        created_at: "2026-06-01T00:00:00Z",
        territorio_ids: ["t1"],
      },
      {
        id: "s2",
        data: hojeISO,
        periodo: "tarde",
        local: "Campinho Rua A",
        publicador_id: null,
        observacao: "faltante",
        created_at: "2026-06-02T00:00:00Z",
        territorio_ids: [],
      },
    ]),
    notaDoMes: vi.fn().mockResolvedValue("Todos os domingos temos duas saídas."),
    salvarNota: vi.fn(),
    excluirSaida: vi.fn(),
  };
});
vi.mock("../lib/territorios", async (orig) => {
  const actual = await (orig() as Promise<Record<string, unknown>>);
  return {
    ...actual,
    listTerritorios: vi.fn().mockResolvedValue([
      { id: "t1", numero: "6", nome: "Centro", limites: null, ativo: true, created_at: "" },
    ]),
  };
});
vi.mock("../lib/publicadores", () => ({
  listNomesPublicadores: vi
    .fn()
    .mockResolvedValue([
      { id: "p1", nome: "Kleber", telefone: null, created_at: "", user_id: "conta-kleber" },
    ]),
}));
vi.mock("../lib/quadras", async (orig) => {
  const actual = await (orig() as Promise<Record<string, unknown>>);
  return { ...actual, listMarcas: vi.fn().mockResolvedValue([]) };
});

const toBlob = vi.fn();
const pdfMock = vi.fn((_documento: { props: { escala: unknown } }) => ({ toBlob }));
vi.mock("@react-pdf/renderer", () => ({ pdf: pdfMock }));
vi.mock("../pdf/EscalaSemanaPdf", () => ({
  EscalaSemanaPdf: ({ escala }: { escala: unknown }) => ({ escala }),
}));
vi.mock("../pdf/EscalaGruposPdf", () => ({
  EscalaGruposPdf: ({ escala }: { escala: unknown }) => ({ escala }),
}));
const pdfParaPng = vi.fn();
const entregar = vi.fn();
vi.mock("../pdf/imagem", () => ({
  pdfParaPng: (...a: unknown[]) => pdfParaPng(...a),
  entregar: (...a: unknown[]) => entregar(...a),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

function montar() {
  return render(
    <MemoryRouter>
      <Calendario />
    </MemoryRouter>,
  );
}

vi.mock("../lib/rodadas", async (orig) => ({
  ...(await (orig() as Promise<Record<string, unknown>>)),
  listRodadas: vi.fn().mockResolvedValue([]),
  comecarRodadaEmTodos: vi.fn().mockResolvedValue(undefined),
}));

const rolar = vi.fn();
Element.prototype.scrollIntoView = rolar;

describe("lista do celular", () => {
  it("rola até o card de hoje ao abrir", async () => {
    rolar.mockClear();
    montar();

    await waitFor(() => expect(rolar).toHaveBeenCalledTimes(1));
    expect(rolar.mock.contexts[0]).toHaveTextContent(/hoje/i);
    expect(rolar.mock.contexts[0]).toHaveTextContent("Gruta da Ilha");
  });

  it("abre o dia com o atalho para marcar quadras, não o formulário", async () => {
    montar();
    const abrir = await screen.findAllByRole("button", { name: /Abrir saída de/ });
    fireEvent.click(abrir[0]);

    expect(
      await screen.findByRole("link", { name: /Nº 6/ }),
    ).toHaveAttribute("href", "/saida/s1/territorio/t1");
    expect(screen.queryByText("Editando uma saída")).not.toBeInTheDocument();
  });
});

describe("Calendario", () => {
  it("mostra o ponto de encontro, o dirigente e o território da saída", async () => {
    montar();
    await waitFor(() =>
      expect(screen.getAllByText("Gruta da Ilha").length).toBeGreaterThan(0),
    );
    expect(screen.getAllByText("Kleber").length).toBeGreaterThan(0);
    expect(
      screen.getAllByRole("link", { name: /mapa do território 6/i }).length,
    ).toBeGreaterThan(0);
  });

  it("marca a saída sem dirigente como a definir", async () => {
    montar();
    await waitFor(() =>
      expect(screen.getAllByText(/a definir/i).length).toBeGreaterThan(0),
    );
  });

  it("marca a saída da tarde", async () => {
    montar();
    await waitFor(() => expect(screen.getAllByText("tarde").length).toBeGreaterThan(0));
  });

  it("carrega o aviso do mês", async () => {
    montar();
    await waitFor(() =>
      expect(screen.getByDisplayValue("Todos os domingos temos duas saídas.")).toBeInTheDocument(),
    );
  });
});

describe("dias de outro mês", () => {
  it("não mostra saída que caiu num dia emprestado da grade", async () => {
    const { listSaidas, gradeDoMes, mesmoMes } = await import("../lib/saidas");
    const agora = new Date();
    const mes = { ano: agora.getFullYear(), mes: agora.getMonth() + 1 };
    const emprestado = gradeDoMes(mes).find((d) => !mesmoMes(d, mes));
    expect(emprestado).toBeDefined();

    vi.mocked(listSaidas).mockResolvedValueOnce([
      {
        id: "s9",
        data: emprestado!,
        periodo: "manha",
        local: "Ponto do mês vizinho",
        publicador_id: null,
        observacao: null,
        created_at: "2026-06-01T00:00:00Z",
        territorio_ids: [],
      },
    ]);

    montar();

    await waitFor(() =>
      expect(screen.queryByRole("status")).not.toBeInTheDocument(),
    );
    expect(screen.queryByText("Ponto do mês vizinho")).not.toBeInTheDocument();
  });

  it("pede ao Supabase só o intervalo do mês, não o da grade", async () => {
    const { listSaidas } = await import("../lib/saidas");
    vi.mocked(listSaidas).mockClear();

    montar();

    await waitFor(() => expect(listSaidas).toHaveBeenCalled());
    const [de, ate] = vi.mocked(listSaidas).mock.calls[0];
    expect(de.slice(-2)).toBe("01");
    expect(de.slice(0, 7)).toBe(ate.slice(0, 7));
  });
});

describe("exportar a escala como imagem", () => {
  beforeEach(() => {
    toBlob.mockResolvedValue(new Blob(["%PDF"], { type: "application/pdf" }));
    pdfParaPng.mockReset().mockResolvedValue(new Blob(["png"], { type: "image/png" }));
    entregar.mockReset().mockResolvedValue(undefined);
  });

  it.each([
    ["Imagem da semana", /^escala-semana-\d{4}-\d{2}\.png$/],
    ["Imagem dos domingos", /^escala-domingos-\d{4}-\d{2}\.png$/],
  ])("%s entrega o PNG do mês exibido", async (botao, nome) => {
    montar();
    await waitFor(() => expect(screen.getByRole("button", { name: botao })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: botao }));

    await waitFor(() => expect(entregar).toHaveBeenCalledTimes(1));
    const arquivo = entregar.mock.calls[0][0] as File;
    expect(arquivo.name).toMatch(nome);
    expect(arquivo.type).toBe("image/png");
    expect(pdfParaPng).toHaveBeenCalledWith(expect.any(Blob));
  });

  it("os dois botões continuam habilitados num mês sem saída nenhuma", async () => {
    const { listSaidas } = await import("../lib/saidas");
    vi.mocked(listSaidas).mockResolvedValueOnce([]);

    montar();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Imagem da semana" })).toBeEnabled(),
    );
    expect(screen.getByRole("button", { name: "Imagem dos domingos" })).toBeEnabled();
  });

  it.each(["Imagem da semana", "Imagem dos domingos"])(
    "avisa por toast quando a geração falha: %s",
    async (botao) => {
      const { toast } = await import("sonner");
      vi.mocked(toast.error).mockClear();
      pdfParaPng.mockRejectedValue(new Error("canvas"));

      montar();
      await waitFor(() => expect(screen.getByRole("button", { name: botao })).toBeEnabled());
      fireEvent.click(screen.getByRole("button", { name: botao }));

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith("Não foi possível gerar a imagem."),
      );
    },
  );
});

describe("virada para os grupos no sábado", () => {
  it("dezembro/2026 separa os domingos; janeiro/2027, os sábados", async () => {
    const { listSaidas } = await import("../lib/saidas");
    entregar.mockReset().mockResolvedValue(undefined);
    toBlob.mockResolvedValue(new Blob(["%PDF"]));
    pdfParaPng.mockReset().mockResolvedValue(new Blob(["png"]));
    montar();
    expect(await screen.findByRole("heading", { name: "domingos" })).toBeInTheDocument();
    expect(screen.getByText("sáb")).toBeInTheDocument();
    expect(screen.queryByText("dom")).not.toBeInTheDocument();

    const [modelo] = await vi.mocked(listSaidas)("", "");
    vi.mocked(listSaidas).mockResolvedValueOnce([
      { ...modelo, id: "g1", data: "2027-01-02", local: "Campinho" },
      { ...modelo, id: "j1", data: "2027-01-03", local: "Todos juntos" },
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Próximo mês" }));

    const secao = await screen.findByRole("region", { name: "sábados" });
    expect(secao).toHaveTextContent("Campinho");
    expect(secao).not.toHaveTextContent("Todos juntos");
    expect(screen.getByText("dom")).toBeInTheDocument();
    expect(screen.queryByText("sáb")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Imagem dos sábados" }));
    await waitFor(() => expect(entregar).toHaveBeenCalledTimes(1));
    expect((entregar.mock.calls[0][0] as File).name).toBe("escala-sabados-2027-01.png");
  });
});

describe("usuário comum", () => {
  it("vê as saídas e marca quadras, sem editar a escala", async () => {
    const { AdminContext, ContaContext } = await import("../auth/papel");
    render(
      <ContaContext.Provider value="conta-kleber">
        <AdminContext.Provider value={false}>
          <MemoryRouter>
            <Calendario />
          </MemoryRouter>
        </AdminContext.Provider>
      </ContaContext.Provider>,
    );
    await waitFor(() =>
      expect(screen.getAllByText("Gruta da Ilha").length).toBeGreaterThan(0),
    );
    expect(screen.queryByRole("button", { name: /adicionar saída/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Importar escala/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Imagem da semana" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Imagem dos domingos" })).not.toBeInTheDocument();
    expect(screen.getByDisplayValue("Todos os domingos temos duas saídas.")).toHaveAttribute(
      "readonly",
    );

    fireEvent.click(screen.getAllByRole("button", { name: /Abrir saída de/ })[0]);
    expect(await screen.findByText(/saída\(s\) neste dia/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /excluir/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Nº 6/ })).toHaveAttribute(
      "href",
      "/saida/s1/territorio/t1",
    );
  });
});

describe("conta sem publicador", () => {
  it("não oferece marcar quadras a quem o admin não ligou a um publicador", async () => {
    const { AdminContext, ContaContext } = await import("../auth/papel");
    render(
      <ContaContext.Provider value="conta-estranha">
        <AdminContext.Provider value={false}>
          <MemoryRouter>
            <Calendario />
          </MemoryRouter>
        </AdminContext.Provider>
      </ContaContext.Provider>,
    );
    await waitFor(() =>
      expect(screen.getAllByText("Gruta da Ilha").length).toBeGreaterThan(0),
    );
    fireEvent.click(screen.getAllByRole("button", { name: /Abrir saída de/ })[0]);
    expect(await screen.findByText(/saída\(s\) neste dia/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Nº 6/ })).not.toBeInTheDocument();
  });
});

describe("minhas saídas", () => {
  it("destaca a saída que a conta logada dirige", async () => {
    const { ContaContext } = await import("../auth/papel");
    render(
      <ContaContext.Provider value="conta-kleber">
        <MemoryRouter>
          <Calendario />
        </MemoryRouter>
      </ContaContext.Provider>,
    );
    expect(await screen.findByText("você dirige")).toBeInTheDocument();
  });

  it("não destaca nada para quem não é o dirigente", async () => {
    const { ContaContext } = await import("../auth/papel");
    render(
      <ContaContext.Provider value="outra-conta">
        <MemoryRouter>
          <Calendario />
        </MemoryRouter>
      </ContaContext.Provider>,
    );
    await waitFor(() => expect(screen.getAllByText("Gruta da Ilha").length).toBeGreaterThan(0));
    expect(screen.queryByText("você dirige")).not.toBeInTheDocument();
  });
});

describe("importar escala", () => {
  it("não existe mais, nem para admin", async () => {
    montar();
    expect(await screen.findByRole("button", { name: "Imagem da semana" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Importar escala/ })).not.toBeInTheDocument();
  });
});
