import { StyleSheet } from "@react-pdf/renderer";
import { MONO, SANS } from "./fontes";

export const MARGEM = 12;
export const DIVISA_GRUPOS = 2;
export const DIVISA_SEMANA = 3;
export const ESPACO_DO_DIA = 1;

export const MATIZ = [
  "#f6eee1",
  "#e6f1e9",
  "#e5f0ef",
  "#e4eef3",
  "#e4ecf6",
  "#e6e9f5",
  "#f2eee4",
];

export const COR = {
  ink: "#29323c",
  inkSoft: "#67707d",
  jwblue: "#33507d",
  celeste: "#c6d8ed",
  celesteWash: "#eef3f9",
  mist: "#eceff3",
};

export const LARGURA_SEMANA = 1600;
export const LARGURA_GRUPOS = 842;
export const PADDING_SEMANA = 3;
export const PADDING_GRUPOS = 6;

function colunaUtil(
  largura: number,
  colunas: number,
  padding: number,
  borda: number,
): number {
  return (largura - 2 * MARGEM - borda) / colunas - borda - 2 * padding;
}

export const colunaUtilSemana = colunaUtil(LARGURA_SEMANA, 6, PADDING_SEMANA, DIVISA_SEMANA);
export const colunaUtilGrupos = (colunas: number) =>
  colunaUtil(LARGURA_GRUPOS, colunas, PADDING_GRUPOS, DIVISA_GRUPOS);

export function semLetraSozinha(texto: string): string {
  return texto.replace(/(^|\s)(\S{1,6}) (\S{1,2})$/, "$1$2\u00a0$3");
}

export function rotuloTerritorios(territorios: string[]): string {
  return territorios.length === 1
    ? `Território ${territorios[0]}`
    : `Territórios ${territorios.join(" · ")}`;
}

export const base = StyleSheet.create({
  pagina: {
    fontFamily: SANS,
    color: COR.ink,
    padding: MARGEM,
  },
  periodo: {
    fontFamily: MONO,
    fontWeight: 700,
    fontStyle: "normal",
    letterSpacing: 0.5,
    color: COR.ink,
    textTransform: "uppercase",
    textAlign: "center",
    lineHeight: 1.05,
  },
  local: {
    fontWeight: 700,
    color: COR.jwblue,
    textAlign: "center",
    lineHeight: 1.12,
    textTransform: "uppercase",
  },
  dirigente: {
    color: COR.ink,
    textAlign: "center",
    lineHeight: 1.12,
    textTransform: "uppercase",
  },
  territorios: {
    color: COR.inkSoft,
    textAlign: "center",
    lineHeight: 1.12,
    textTransform: "uppercase",
  },
  pe: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  avisos: { flexDirection: "row", alignItems: "baseline", flex: 1 },
  avisosRotulo: {
    fontWeight: 700,
    letterSpacing: 1,
    color: COR.inkSoft,
    textTransform: "uppercase",
    marginRight: 6,
  },
  avisosTexto: {
    color: COR.ink,
    flex: 1,
    textTransform: "uppercase",
  },
});
