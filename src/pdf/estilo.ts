import { StyleSheet } from "@react-pdf/renderer";
import { MONO, SANS } from "./fontes";

export const MARGEM = 12;
export const BORDA = 0.6;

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
  inkFaint: "#98a1ae",
  line: "#dde3ea",
  jwblue: "#33507d",
  ocre: "#8a6636",
  mist: "#eceff3",
};

export const LARGURA_SEMANA = 842;
export const LARGURA_DOMINGOS = 842;
export const PADDING_SEMANA = 3;
export const PADDING_DOMINGOS = 6;

function colunaUtil(largura: number, colunas: number, padding: number): number {
  return (largura - 2 * MARGEM - BORDA) / colunas - BORDA - 2 * padding;
}

export const colunaUtilSemana = colunaUtil(LARGURA_SEMANA, 6, PADDING_SEMANA);
export const colunaUtilDomingos = (colunas: number) =>
  colunaUtil(LARGURA_DOMINGOS, colunas, PADDING_DOMINGOS);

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
  cabecalho: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  rotulo: {
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: 1.2,
    color: COR.inkSoft,
    textTransform: "uppercase",
  },
  mes: {
    fontSize: 26,
    fontWeight: 700,
    color: COR.jwblue,
    textTransform: "uppercase",
  },
  periodo: {
    fontFamily: MONO,
    fontStyle: "normal",
    fontSize: 9,
    letterSpacing: 0.5,
    color: COR.inkFaint,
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
  aDefinir: {
    color: COR.ocre,
    fontStyle: "italic",
    textAlign: "center",
    lineHeight: 1.12,
    textTransform: "uppercase",
  },
  territorios: {
    fontWeight: 700,
    color: COR.ink,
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
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: 1,
    color: COR.inkSoft,
    textTransform: "uppercase",
    marginRight: 6,
  },
  avisosTexto: {
    fontSize: 13,
    color: COR.ink,
    flex: 1,
    textTransform: "uppercase",
  },
  rodape: {
    fontSize: 9,
    color: COR.inkFaint,
    marginLeft: 10,
    textTransform: "uppercase",
  },
});
