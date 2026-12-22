import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { entregar, pdfParaPng } from "./imagem";

const pdfjs = vi.hoisted(() => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: vi.fn(),
}));

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => pdfjs);
vi.mock("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url", () => ({ default: "/pdf.worker.legacy.mjs" }));

const arquivo = new File(["png"], "escala-semana-2026-12.png", { type: "image/png" });

function celular(ehCelular: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({ matches: ehCelular }) as never;
}

describe("entregar", () => {
  const share = vi.fn();
  const canShare = vi.fn();

  beforeEach(() => {
    share.mockReset().mockResolvedValue(undefined);
    canShare.mockReset().mockReturnValue(true);
    Object.assign(navigator, { share, canShare });
    URL.createObjectURL = vi.fn(() => "blob:imagem");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => vi.restoreAllMocks());

  it("no celular, abre o compartilhamento com a imagem", async () => {
    celular(true);

    await entregar(arquivo);

    expect(canShare).toHaveBeenCalledWith({ files: [arquivo] });
    expect(share).toHaveBeenCalledWith({ files: [arquivo] });
  });

  it("no computador, baixa a imagem", async () => {
    celular(false);
    const clique = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const criar = vi.spyOn(document, "createElement");

    await entregar(arquivo);

    expect(share).not.toHaveBeenCalled();
    expect(clique).toHaveBeenCalled();
    const link = criar.mock.results.find((r) => r.value instanceof HTMLAnchorElement)
      ?.value as HTMLAnchorElement;
    expect(link.download).toBe("escala-semana-2026-12.png");
  });

  it("celular que não compartilha arquivos baixa a imagem", async () => {
    celular(true);
    canShare.mockReturnValue(false);
    const clique = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    await entregar(arquivo);

    expect(share).not.toHaveBeenCalled();
    expect(clique).toHaveBeenCalled();
  });

  it("cancelar o compartilhamento não é erro", async () => {
    celular(true);
    share.mockRejectedValue(new DOMException("cancelado", "AbortError"));

    await expect(entregar(arquivo)).resolves.toBeUndefined();
  });

  it("outra falha do compartilhamento chega a quem chamou", async () => {
    celular(true);
    share.mockRejectedValue(new DOMException("negado", "NotAllowedError"));

    await expect(entregar(arquivo)).rejects.toThrow("negado");
  });
});

describe("pdfParaPng", () => {
  afterEach(() => vi.restoreAllMocks());

  it("usa o pdf.js legacy, que roda nos celulares sem as APIs mais novas do JavaScript", async () => {
    const render = vi.fn(() => ({ promise: Promise.resolve() }));
    const destroy = vi.fn();
    pdfjs.getDocument.mockReturnValue({
      promise: Promise.resolve({
        getPage: async () => ({
          getViewport: ({ scale }: { scale: number }) => ({ width: 842 * scale, height: 300 * scale }),
          render,
        }),
      }),
      destroy,
    });
    const png = new Blob(["png"], { type: "image/png" });
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((feito) => feito(png));

    const resultado = await pdfParaPng(new Blob(["%PDF"], { type: "application/pdf" }));

    expect(resultado).toBe(png);
    expect(pdfjs.GlobalWorkerOptions.workerSrc).toBe("/pdf.worker.legacy.mjs");
    const { canvas } = (render.mock.calls[0] as unknown as [{ canvas: HTMLCanvasElement }])[0];
    expect([canvas.width, canvas.height]).toEqual([1684, 600]);
    expect(destroy).toHaveBeenCalled();
  });
});
