import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { describe, it, expect, vi } from "vitest";
import { Campo } from "./Campo";

const bounds = vi.fn();
const estados = vi.fn();
const paradasProp = vi.fn();

vi.mock("../map/BaseMap", () => ({
  BaseMap: (props: { bounds?: unknown; children?: React.ReactNode }) => {
    bounds(props.bounds);
    return <div data-testid="map">{props.children}</div>;
  },
}));
vi.mock("../map/TerritorioPolygon", () => ({
  TerritorioPolygon: (props: { estados?: unknown; paradas?: unknown }) => {
    estados(props.estados);
    paradasProp(props.paradas);
    return <div data-testid="poly" />;
  },
}));
vi.mock("../lib/quadras", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/quadras")>()),
  listMarcas: vi.fn().mockResolvedValue([
    {
      saida_id: "s1",
      territorio_id: "t1",
      quadra_id: "quadra-a",
      data: "2026-07-12",
      local: null,
      publicador_id: null,
    },
  ]),
  listParadas: vi.fn().mockResolvedValue([]),
}));
vi.mock("../lib/publicadores", () => ({
  listNomesPublicadores: vi.fn().mockResolvedValue([]),
}));
vi.mock("../lib/territorios", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/territorios")>()),
  listTerritorios: vi.fn().mockResolvedValue([
    {
      id: "t1",
      numero: "12",
      nome: "Centro",
      limites: {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { id: "quadra-a" },
            geometry: {
              type: "Polygon",
              coordinates: [
                [
                  [-46, -23],
                  [-45, -23],
                  [-45, -22],
                  [-46, -22],
                  [-46, -23],
                ],
              ],
            },
          },
          {
            type: "Feature",
            properties: { id: "quadra-b" },
            geometry: {
              type: "Polygon",
              coordinates: [
                [
                  [-44, -21],
                  [-43, -21],
                  [-43, -20],
                  [-44, -20],
                  [-44, -21],
                ],
              ],
            },
          },
        ],
      },
      ativo: true,
     
      created_at: "",
    },
  ]),
}));

vi.mock("../lib/rodadas", async (orig) => ({
  ...(await (orig() as Promise<Record<string, unknown>>)),
  listRodadas: vi.fn().mockResolvedValue([]),
  comecarRodadaEmTodos: vi.fn().mockResolvedValue(undefined),
}));

describe("Campo", () => {
  it("volta ao calendário quando veio de lá", async () => {
    render(
      <MemoryRouter
        initialEntries={[{ pathname: "/campo/t1", state: { voltar: "calendario" } }]}
      >
        <Routes>
          <Route path="/campo/:id" element={<Campo />} />
        </Routes>
      </MemoryRouter>,
    );
    const link = await screen.findByRole("link", { name: /calendário/i });
    expect(link).toHaveAttribute("href", "/calendario");
  });

  it("renderiza o polígono do território pedido", async () => {
    render(
      <MemoryRouter initialEntries={["/campo/t1"]}>
        <Routes>
          <Route path="/campo/:id" element={<Campo />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId("poly")).toBeInTheDocument());
  });

  it("enquadra o mapa em todas as quadras do território", async () => {
    render(
      <MemoryRouter initialEntries={["/campo/t1"]}>
        <Routes>
          <Route path="/campo/:id" element={<Campo />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId("poly")).toBeInTheDocument());
    expect(bounds).toHaveBeenLastCalledWith([
      [-46, -23],
      [-43, -20],
    ]);
  });

  it("pinta as quadras já feitas na rodada e deixa as outras como faltantes", async () => {
    render(
      <MemoryRouter initialEntries={["/campo/t1"]}>
        <Routes>
          <Route path="/campo/:id" element={<Campo />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId("poly")).toBeInTheDocument());
    expect(estados).toHaveBeenLastCalledWith({ "quadra-a": "feita" });
  });

  it("pinta as quadras em andamento e passa os pinos ao mapa", async () => {
    const { listParadas } = await import("../lib/quadras");
    vi.mocked(listParadas).mockResolvedValueOnce([
      {
        id: "pino-1",
        observacao: "casa 120",
        created_at: "2026-07-12T10:00:00Z",
        territorio_id: "t1",
        quadra_id: "quadra-b",
        saida_id: "s1",
        lng: -43.5,
        lat: -20.5,
        data: "2026-07-12",
        local: null,
        publicador_id: null,
      },
    ]);
    render(
      <MemoryRouter initialEntries={["/campo/t1"]}>
        <Routes>
          <Route path="/campo/:id" element={<Campo />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId("poly")).toBeInTheDocument());
    expect(estados).toHaveBeenLastCalledWith({
      "quadra-a": "feita",
      "quadra-b": "andamento",
    });
    expect(paradasProp).toHaveBeenLastCalledWith([
      { id: "pino-1", quadraId: "quadra-b", lng: -43.5, lat: -20.5, observacao: "casa 120" },
    ]);
  });
});
