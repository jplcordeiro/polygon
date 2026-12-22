import { render, screen, waitFor, act, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { MarcarQuadras } from "./MarcarQuadras";
import type { EstadoQuadra } from "../map/TerritorioPolygon";
import { AdminContext } from "../auth/papel";

const props: {
  estados?: Record<string, EstadoQuadra>;
  paradas?: { id: string; quadraId: string; lng: number; lat: number; observacao: string | null }[];
  onQuadraClick?: (id: string, lngLat: { lng: number; lat: number }) => void;
  onParadaClick?: (id: string) => void;
  historicoDe?: (quadraId: string) => { dirigente: string | null }[];
} = {};

vi.mock("../map/BaseMap", () => ({
  BaseMap: (p: { children?: React.ReactNode }) => (
    <div data-testid="map">{p.children}</div>
  ),
}));
vi.mock("../map/TerritorioPolygon", () => ({
  TerritorioPolygon: (p: {
    estados?: Record<string, EstadoQuadra>;
    paradas?: { id: string; quadraId: string; lng: number; lat: number; observacao: string | null }[];
    onQuadraClick?: (id: string, lngLat: { lng: number; lat: number }) => void;
    onParadaClick?: (id: string) => void;
    historicoDe?: (quadraId: string) => { dirigente: string | null }[];
  }) => {
    props.historicoDe = p.historicoDe;
    props.estados = p.estados;
    props.paradas = p.paradas;
    props.onQuadraClick = p.onQuadraClick;
    props.onParadaClick = p.onParadaClick;
    return <div data-testid="poly" />;
  },
}));

vi.mock("../lib/territorios", async (importOriginal) => {
  const quadra = (id: string, lng: number): GeoJSON.Feature<GeoJSON.Polygon> => ({
    type: "Feature",
    properties: { id },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [lng, -23],
          [lng + 1, -23],
          [lng + 1, -22],
          [lng, -23],
        ],
      ],
    },
  });
  return {
    ...(await importOriginal<typeof import("../lib/territorios")>()),
    listTerritorios: vi.fn().mockResolvedValue([
      {
        id: "t1",
        numero: "6",
        nome: "Centro",
        limites: {
          type: "FeatureCollection",
          features: [quadra("qa", -46), quadra("qb", -44), quadra("qc", -42)],
        },
        ativo: true,
        created_at: "",
      },
    ]),
  };
});

vi.mock("../lib/saidas", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/saidas")>()),
  buscarSaida: vi.fn().mockResolvedValue({
    id: "s1",
    data: "2026-07-12",
    periodo: "manha",
    local: "Gruta da Ilha",
    publicador_id: null,
    observacao: null,
    created_at: "",
    territorio_ids: ["t1"],
  }),
}));

vi.mock("../lib/quadras", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/quadras")>()),
  listMarcas: vi.fn(),
  listParadas: vi.fn(),
  marcarQuadra: vi.fn().mockResolvedValue(undefined),
  desmarcarQuadra: vi.fn().mockResolvedValue(undefined),
  pararEm: vi.fn().mockResolvedValue(undefined),
  limparParada: vi.fn().mockResolvedValue(undefined),
  limparParadasDaQuadra: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../lib/publicadores", () => ({
  listNomesPublicadores: vi
    .fn()
    .mockResolvedValue([{ id: "p1", nome: "Kleber", telefone: null, created_at: "", user_id: null }]),
}));

const toastInfo = vi.fn();
const toastSuccess = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    info: (...args: unknown[]) => toastInfo(...args),
    success: (...args: unknown[]) => toastSuccess(...args),
    error: vi.fn(),
  },
}));

const pino = (over: Partial<import("../lib/quadras").Parada> = {}) => ({
  id: "pino-1",
  observacao: null,
  created_at: "2026-07-12T10:00:00Z",
  territorio_id: "t1",
  quadra_id: "qc",
  saida_id: "s1",
  lng: -45.5,
  lat: -22.5,
  data: "2026-07-12",
  local: null,
  publicador_id: null,
  ...over,
});

async function largarPino(quadraId: string, lngLat: { lng: number; lat: number }, texto?: string) {
  fireEvent.click(screen.getByRole("button", { name: /paramos aqui/i }));
  await act(async () => props.onQuadraClick?.(quadraId, lngLat));
  if (texto !== undefined)
    fireEvent.change(screen.getByLabelText(/observação \(opcional\)/i), {
      target: { value: texto },
    });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
}

async function renderTela({ admin = true }: { admin?: boolean } = {}) {
  render(
    <AdminContext.Provider value={admin}>
      <MemoryRouter initialEntries={["/saida/s1/territorio/t1"]}>
        <Routes>
          <Route
            path="/saida/:saidaId/territorio/:territorioId"
            element={<MarcarQuadras />}
          />
        </Routes>
      </MemoryRouter>
    </AdminContext.Provider>,
  );
  await waitFor(() => expect(screen.getByTestId("poly")).toBeInTheDocument());
}

vi.mock("../lib/rodadas", async (orig) => ({
  ...(await (orig() as Promise<Record<string, unknown>>)),
  listRodadas: vi.fn().mockResolvedValue([]),
  comecarRodadaEmTodos: vi.fn().mockResolvedValue(undefined),
}));

describe("MarcarQuadras", () => {
  beforeEach(async () => {
    const { listMarcas, listParadas, marcarQuadra, desmarcarQuadra, pararEm, limparParada, limparParadasDaQuadra } =
      await import("../lib/quadras");
    vi.mocked(marcarQuadra).mockClear();
    vi.mocked(desmarcarQuadra).mockClear();
    vi.mocked(pararEm).mockReset();
    vi.mocked(pararEm).mockImplementation(
      async (saida_id, territorio_id, quadra_id, lng, lat, observacao) => ({
        id: "novo",
        saida_id,
        territorio_id,
        quadra_id,
        lng,
        lat,
        observacao,
        created_at: "2026-07-12T11:00:00Z",
      }),
    );
    vi.mocked(limparParada).mockClear();
    vi.mocked(limparParadasDaQuadra).mockClear();
    vi.mocked(listParadas).mockResolvedValue([]);
    vi.mocked(listMarcas).mockResolvedValue([
      {
        saida_id: "s1",
        territorio_id: "t1",
        quadra_id: "qa",
        data: "2026-07-12",
        local: null,
        publicador_id: null,
      },
      {
        saida_id: "s0",
        territorio_id: "t1",
        quadra_id: "qb",
        data: "2026-07-05",
        local: null,
        publicador_id: null,
      },
    ]);
    toastInfo.mockClear();
    toastSuccess.mockClear();
  });

  it("mostra a data da saída que está sendo marcada, não a de hoje", async () => {
    await renderTela();
    expect(screen.getByText(/12\/07\/2026/)).toBeInTheDocument();
    expect(screen.getByText(/território nº 6/i)).toBeInTheDocument();
  });

  it("separa o que esta saída fez do que outra saída da rodada já tinha feito", async () => {
    await renderTela();
    expect(props.estados).toEqual({ qa: "feita", qb: "outra" });
  });

  it("marca a quadra que faltava", async () => {
    const { marcarQuadra } = await import("../lib/quadras");
    await renderTela();

    await act(async () => props.onQuadraClick?.("qc", { lng: -42, lat: -22 }));

    expect(marcarQuadra).toHaveBeenCalledWith("s1", "t1", "qc");
    await waitFor(() => expect(props.estados?.qc).toBe("feita"));
  });

  it("desmarca a quadra que esta saída tinha marcado", async () => {
    const { desmarcarQuadra } = await import("../lib/quadras");
    await renderTela();

    await act(async () => props.onQuadraClick?.("qa", { lng: -46, lat: -22 }));

    expect(desmarcarQuadra).toHaveBeenCalledWith("s1", "t1", "qa");
    await waitFor(() => expect(props.estados?.qa).toBeUndefined());
  });

  it("não mexe na quadra feita em outra saída: só explica de quando ela é", async () => {
    const { marcarQuadra, desmarcarQuadra } = await import("../lib/quadras");
    await renderTela();

    await act(async () => props.onQuadraClick?.("qb", { lng: -44, lat: -22 }));

    expect(marcarQuadra).not.toHaveBeenCalled();
    expect(desmarcarQuadra).not.toHaveBeenCalled();
    expect(toastInfo).toHaveBeenCalledWith(expect.stringContaining("05/07/2026"));
    expect(screen.queryByRole("button", { name: /nova rodada/i })).not.toBeInTheDocument();
    expect(props.estados?.qb).toBe("outra");
  });

  it("marcar a última quadra avisa que o território foi concluído", async () => {
    await renderTela();

    await act(async () => props.onQuadraClick?.("qc", { lng: -42, lat: -22 }));

    expect(toastSuccess).toHaveBeenCalledWith(expect.stringMatching(/concluído/i));
    expect(await screen.findByText(/3 de 3 quadras/i)).toBeInTheDocument();
    expect(
      screen.getByText("Todas as quadras feitas. A próxima começa em Territórios → Nova rodada em todos."),
    ).toBeInTheDocument();
  });

  it("comum vê o território concluído sem apontar para Territórios", async () => {
    await renderTela({ admin: false });

    await act(async () => props.onQuadraClick?.("qc", { lng: -42, lat: -22 }));

    expect(await screen.findByText(/3 de 3 quadras/i)).toBeInTheDocument();
    expect(screen.getByText("Todas as quadras feitas.")).toBeInTheDocument();
    expect(screen.queryByText(/Territórios →/)).not.toBeInTheDocument();
  });

  it("mostra o nome do dirigente no histórico da quadra", async () => {
    const { listMarcas } = await import("../lib/quadras");
    vi.mocked(listMarcas).mockResolvedValue([
      {
        saida_id: "s0",
        territorio_id: "t1",
        quadra_id: "qb",
        data: "2026-07-05",
        local: null,
        publicador_id: "p1",
      },
    ]);
    await renderTela({ admin: false });

    expect(props.historicoDe?.("qb")[0].dirigente).toBe("Kleber");
  });

  it("conta as quadras feitas na rodada", async () => {
    await renderTela();
    expect(screen.getByText(/2 de 3 quadras/i)).toBeInTheDocument();
  });

  it("no modo paramos, tocar numa quadra grava o ponto onde tocou", async () => {
    const { pararEm } = await import("../lib/quadras");
    await renderTela();

    await largarPino("qc", { lng: -45.5, lat: -22.5 });

    expect(pararEm).toHaveBeenCalledWith("s1", "t1", "qc", -45.5, -22.5, null, []);
    await waitFor(() => expect(props.estados?.qc).toBe("andamento"));
  });

  it("no modo paramos, largar pino numa quadra feita tira a marca e vira andamento", async () => {
    const { pararEm, desmarcarQuadra } = await import("../lib/quadras");
    await renderTela();

    await largarPino("qa", { lng: -46, lat: -23 });

    expect(pararEm).toHaveBeenCalledWith("s1", "t1", "qa", -46, -23, null, []);
    expect(desmarcarQuadra).toHaveBeenCalledWith("s1", "t1", "qa");
    await waitFor(() => expect(props.estados?.qa).toBe("andamento"));
  });

  it("pôr o segundo pino na mesma quadra mantém o primeiro", async () => {
    const { listParadas, pararEm } = await import("../lib/quadras");
    vi.mocked(listParadas).mockResolvedValue([pino()]);
    await renderTela();

    await largarPino("qc", { lng: -45.4, lat: -22.4 });

    expect(pararEm).toHaveBeenCalledWith("s1", "t1", "qc", -45.4, -22.4, null, []);
    await waitFor(() =>
      expect(props.paradas?.filter((p) => p.quadraId === "qc")).toHaveLength(2),
    );
  });

  it("a observação digitada vai para pararEm, sem espaços nas pontas", async () => {
    const { pararEm } = await import("../lib/quadras");
    await renderTela();

    await largarPino("qc", { lng: -45.5, lat: -22.5 }, "  casa 120 ");

    expect(pararEm).toHaveBeenCalledWith("s1", "t1", "qc", -45.5, -22.5, "casa 120", []);
    await waitFor(() =>
      expect(props.paradas).toEqual([
        expect.objectContaining({ quadraId: "qc", observacao: "casa 120" }),
      ]),
    );
  });

  it("cancelar não grava o pino", async () => {
    const { pararEm } = await import("../lib/quadras");
    await renderTela();

    fireEvent.click(screen.getByRole("button", { name: /paramos aqui/i }));
    await act(async () => props.onQuadraClick?.("qc", { lng: -45.5, lat: -22.5 }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(pararEm).not.toHaveBeenCalled();
    expect(screen.queryByLabelText(/observação \(opcional\)/i)).not.toBeInTheDocument();
    expect(props.estados?.qc).toBeUndefined();
  });

  it("o pino de uma saída anterior é substituído pelo novo", async () => {
    const { listParadas, pararEm } = await import("../lib/quadras");
    vi.mocked(listParadas).mockResolvedValue([
      pino({ id: "pino-velho", saida_id: "s0", data: "2026-07-05" }),
    ]);
    await renderTela();

    await largarPino("qc", { lng: -45.4, lat: -22.4 });

    expect(pararEm).toHaveBeenCalledWith("s1", "t1", "qc", -45.4, -22.4, null, ["pino-velho"]);
    await waitFor(() => expect(props.paradas?.map((p) => p.id)).toEqual(["novo"]));
  });

  it("saída mais antiga não pode pôr pino onde há pino mais novo", async () => {
    const { listParadas, pararEm } = await import("../lib/quadras");
    vi.mocked(listParadas).mockResolvedValue([
      pino({ saida_id: "s9", data: "2026-07-20" }),
    ]);
    await renderTela();

    fireEvent.click(screen.getByRole("button", { name: /paramos aqui/i }));
    await act(async () => props.onQuadraClick?.("qc", { lng: -45.5, lat: -22.5 }));

    expect(toastInfo).toHaveBeenCalledWith(
      "Esta quadra já tem ponto de parada da saída de 20/07.",
    );
    expect(screen.queryByLabelText(/observação \(opcional\)/i)).not.toBeInTheDocument();
    expect(pararEm).not.toHaveBeenCalled();
  });

  it("tocar no pino mostra a nota, e Remover apaga pelo id", async () => {
    const { listParadas, limparParada } = await import("../lib/quadras");
    vi.mocked(listParadas).mockResolvedValue([pino({ observacao: "casa 120" })]);
    await renderTela();

    await act(async () => props.onParadaClick?.("pino-1"));

    expect(screen.getByText("casa 120")).toBeInTheDocument();
    expect(limparParada).not.toHaveBeenCalled();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Remover" })));

    expect(limparParada).toHaveBeenCalledWith("pino-1");
    await waitFor(() => expect(props.estados?.qc).toBeUndefined());
  });

  it("o pino que ainda está sendo gravado não abre para remover", async () => {
    const { pararEm, limparParada } = await import("../lib/quadras");
    vi.mocked(pararEm).mockImplementation(() => new Promise(() => {}));
    await renderTela();

    await largarPino("qc", { lng: -45.5, lat: -22.5 }, "casa 120");
    const provisorio = props.paradas?.find((p) => p.quadraId === "qc");
    expect(provisorio).toBeDefined();

    await act(async () => props.onParadaClick?.(provisorio!.id));

    expect(screen.queryByRole("button", { name: "Remover" })).not.toBeInTheDocument();
    expect(limparParada).not.toHaveBeenCalled();
  });

  it("pino sem nota mostra que não há observação", async () => {
    const { listParadas } = await import("../lib/quadras");
    vi.mocked(listParadas).mockResolvedValue([pino()]);
    await renderTela();

    await act(async () => props.onParadaClick?.("pino-1"));

    expect(screen.getByText("Sem observação")).toBeInTheDocument();
  });

  it("no modo feita, marcar uma quadra que tinha pinos limpa todos", async () => {
    const { listParadas, marcarQuadra, limparParadasDaQuadra } = await import("../lib/quadras");
    vi.mocked(listParadas).mockResolvedValue([
      {
        id: "pino-1",
        observacao: null,
        created_at: "2026-07-12T10:00:00Z",
        territorio_id: "t1",
        quadra_id: "qc",
        saida_id: "s1",
        lng: -45.5,
        lat: -22.5,
        data: "2026-07-12",
        local: null,
        publicador_id: null,
      },
    ]);
    await renderTela();

    await act(async () => props.onQuadraClick?.("qc", { lng: -45.5, lat: -22.5 }));

    expect(marcarQuadra).toHaveBeenCalledWith("s1", "t1", "qc");
    expect(limparParadasDaQuadra).toHaveBeenCalledWith("t1", "qc");
    await waitFor(() => expect(props.estados?.qc).toBe("feita"));
  });

  it("saída anterior ao início da rodada: a quadra já marcada continua marcada", async () => {
    const { listRodadas } = await import("../lib/rodadas");
    const { marcarQuadra, desmarcarQuadra } = await import("../lib/quadras");
    vi.mocked(listRodadas).mockResolvedValue([
      {
        id: "r1",
        territorio_id: "t1",
        inicio: "2026-07-13",
        nome: "Convites do congresso",
        created_at: "",
      },
    ]);
    await renderTela();

    expect(props.estados?.qa).toBe("feita");

    await act(async () => props.onQuadraClick?.("qa", { lng: -46, lat: -22 }));

    expect(marcarQuadra).not.toHaveBeenCalled();
    expect(desmarcarQuadra).toHaveBeenCalledWith("s1", "t1", "qa");
  });
});
