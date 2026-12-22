import { describe, it, expect } from "vitest";
import { semLetraSozinha } from "./estilo";

describe("semLetraSozinha", () => {
  it("prende a letra final à palavra curta anterior", () => {
    expect(semLetraSozinha("Campinho Rua A")).toBe("Campinho Rua\u00a0A");
  });

  it("não prende a uma palavra longa, que estouraria a coluna", () => {
    expect(semLetraSozinha("Congregação A")).toBe("Congregação A");
  });

  it("não mexe quando a última palavra não é curta", () => {
    expect(semLetraSozinha("Salão do Reino")).toBe("Salão do Reino");
  });
});
