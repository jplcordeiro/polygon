import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { entregar } from "./imagem";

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
