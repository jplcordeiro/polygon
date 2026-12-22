import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { PinoParada } from "./PinoParada";

describe("PinoParada", () => {
  it("mostra a observação ao lado do pino", () => {
    render(<PinoParada observacao="casa 120" />);
    expect(screen.getByText("casa 120")).toBeInTheDocument();
  });

  it("encurta a observação longa no rótulo", () => {
    render(<PinoParada observacao="paramos na casa de muro azul, número 1240" />);
    expect(screen.getByText("paramos na casa de…")).toBeInTheDocument();
  });

  it("pino sem observação não tem rótulo", () => {
    const { container } = render(<PinoParada observacao={null} />);
    expect(container.textContent).toBe("");
  });

  it("anuncia o ponto e a nota para leitores de tela", () => {
    render(<PinoParada observacao="casa 120" />);
    expect(screen.getByLabelText("Ponto de parada: casa 120")).toBeInTheDocument();
  });
});
