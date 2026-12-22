import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { DomingoEscala, EscalaDomingos, SaidaEscala, Tipografia } from "../lib/escala";
import { BORDA, COR, MATIZ, base, colunaUtil, rotuloTerritorios, semLetraSozinha } from "./estilo";
import { registrarFontes } from "./fontes";
import { Rodape } from "./Rodape";

export const LARGURA_DOMINGOS = 842;
const PADDING = 6;
export const colunaUtilDomingos = (colunas: number) =>
  colunaUtil(LARGURA_DOMINGOS, colunas, PADDING);

const estilos = StyleSheet.create({
  domingo: {
    marginBottom: 8,
    borderTopWidth: BORDA,
    borderLeftWidth: BORDA,
    borderColor: COR.line,
  },
  faixa: {
    backgroundColor: COR.ocre,
    paddingVertical: 4,
    paddingHorizontal: PADDING,
  },
  faixaTexto: {
    fontSize: 18,
    fontWeight: 700,
    letterSpacing: 1.2,
    color: "#ffffff",
    textTransform: "uppercase",
    lineHeight: 1.05,
  },
  linha: { flexDirection: "row" },
  celula: {
    flex: 1,
    borderRightWidth: BORDA,
    borderBottomWidth: BORDA,
    borderColor: COR.line,
    backgroundColor: MATIZ[0],
    paddingHorizontal: PADDING,
    paddingTop: 7,
    paddingBottom: 9,
  },
  celulaVazia: { backgroundColor: COR.mist },
  grupos: {
    color: COR.ink,
    textAlign: "center",
    lineHeight: 1.12,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  espaco: { marginTop: 3 },
});

function Saida({ s, tipo }: { s: SaidaEscala; tipo: Tipografia }) {
  return (
    <>
      {s.periodo === "tarde" && <Text style={base.periodo}>tarde</Text>}
      {s.local && (
        <Text style={[base.local, { fontSize: tipo.local }]}>{semLetraSozinha(s.local)}</Text>
      )}
      {s.observacao && (
        <Text style={[estilos.grupos, estilos.espaco, { fontSize: tipo.observacao }]}>
          {s.observacao}
        </Text>
      )}
      {s.territorios.length > 0 && (
        <Text style={[base.territorios, estilos.espaco, { fontSize: tipo.territorio }]}>
          {rotuloTerritorios(s.territorios)}
        </Text>
      )}
      <Text
        style={[
          s.dirigente === "a definir" ? base.aDefinir : base.dirigente,
          estilos.espaco,
          { fontSize: tipo.dirigente },
        ]}
      >
        {s.dirigente}
      </Text>
    </>
  );
}

function Domingo({ d, tipo }: { d: DomingoEscala; tipo: Tipografia }) {
  return (
    <View style={estilos.domingo}>
      <View style={estilos.faixa}>
        <Text style={estilos.faixaTexto}>{`Domingo ${d.dia}`}</Text>
      </View>
      <View style={estilos.linha}>
        {d.saidas.map((s, i) => (
          <View key={i} style={[estilos.celula, s ? {} : estilos.celulaVazia]}>
            {s && <Saida s={s} tipo={tipo} />}
          </View>
        ))}
      </View>
    </View>
  );
}

export function EscalaDomingosPdf({ escala }: { escala: EscalaDomingos }) {
  registrarFontes();
  return (
    <Document title={`Saídas de campo — domingos — ${escala.titulo}`}>
      <Page size={{ width: LARGURA_DOMINGOS }} wrap={false} style={base.pagina}>
        <View style={base.cabecalho}>
          <Text style={base.rotulo}>Saídas de campo · Domingos</Text>
          <Text style={base.mes}>{escala.titulo}</Text>
        </View>
        {escala.domingos.map((d) => (
          <Domingo key={d.data} d={d} tipo={escala.tipografia} />
        ))}
        <Rodape aviso={escala.aviso} geradoEm={escala.geradoEm} />
      </Page>
    </Document>
  );
}
