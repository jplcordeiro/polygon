import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { DiaEscala, EscalaSemana, SaidaEscala, Tipografia } from "../lib/escala";
import { BORDA, COR, MATIZ, base, colunaUtil, rotuloTerritorios, semLetraSozinha } from "./estilo";
import { MONO, registrarFontes } from "./fontes";
import { Rodape } from "./Rodape";

export const LARGURA_SEMANA = 842;
const PADDING = 3;
export const colunaUtilSemana = colunaUtil(LARGURA_SEMANA, 6, PADDING);

const ABREV_DIA = ["seg", "ter", "qua", "qui", "sex", "sáb"];

const estilos = StyleSheet.create({
  faixa: { flexDirection: "row" },
  faixaDia: {
    flex: 1,
    textAlign: "center",
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: 1,
    color: COR.inkSoft,
    textTransform: "uppercase",
    paddingBottom: 3,
  },
  grade: {
    borderTopWidth: BORDA,
    borderLeftWidth: BORDA,
    borderColor: COR.line,
  },
  semana: { flexDirection: "row" },
  celula: {
    flex: 1,
    minHeight: 64,
    borderRightWidth: BORDA,
    borderBottomWidth: BORDA,
    borderColor: COR.line,
    padding: PADDING,
    paddingBottom: 6,
  },
  celulaVazia: { backgroundColor: COR.mist },
  dia: {
    fontFamily: MONO,
    fontSize: 16,
    color: COR.inkSoft,
    textAlign: "right",
    lineHeight: 1.05,
  },
  saida: { marginTop: 2 },
  saidaSeguinte: {
    marginTop: 5,
    borderTopWidth: BORDA,
    borderColor: "#ffffff",
    paddingTop: 4,
  },
  observacao: {
    fontStyle: "italic",
    color: COR.inkSoft,
    textAlign: "center",
    lineHeight: 1.12,
    textTransform: "uppercase",
  },
});

function Saida({ s, tipo, primeira }: { s: SaidaEscala; tipo: Tipografia; primeira: boolean }) {
  return (
    <View style={[estilos.saida, primeira ? {} : estilos.saidaSeguinte]}>
      {s.periodo === "tarde" && <Text style={base.periodo}>tarde</Text>}
      {s.local && (
        <Text style={[base.local, { fontSize: tipo.local }]}>{semLetraSozinha(s.local)}</Text>
      )}
      <Text
        style={[
          s.dirigente === "a definir" ? base.aDefinir : base.dirigente,
          { fontSize: tipo.dirigente },
        ]}
      >
        {s.dirigente}
      </Text>
      {s.territorios.length > 0 && (
        <Text style={[base.territorios, { fontSize: tipo.territorio }]}>
          {rotuloTerritorios(s.territorios)}
        </Text>
      )}
      {s.observacao && (
        <Text style={[estilos.observacao, { fontSize: tipo.observacao }]}>{s.observacao}</Text>
      )}
    </View>
  );
}

function Celula({ d, tipo }: { d: DiaEscala; tipo: Tipografia }) {
  if (!d.doMes) return <View style={[estilos.celula, estilos.celulaVazia]} />;
  return (
    <View style={[estilos.celula, { backgroundColor: MATIZ[d.diaDaSemana] }]}>
      <Text style={estilos.dia}>{d.dia}</Text>
      {d.saidas.map((s, i) => (
        <Saida key={`${s.periodo}-${i}`} s={s} tipo={tipo} primeira={i === 0} />
      ))}
    </View>
  );
}

export function EscalaSemanaPdf({ escala }: { escala: EscalaSemana }) {
  registrarFontes();
  return (
    <Document title={`Saídas de campo — ${escala.titulo}`}>
      <Page size={{ width: LARGURA_SEMANA }} wrap={false} style={base.pagina}>
        <View style={base.cabecalho}>
          <Text style={base.rotulo}>Saídas de campo</Text>
          <Text style={base.mes}>{escala.titulo}</Text>
        </View>
        <View style={estilos.faixa}>
          {ABREV_DIA.map((d) => (
            <Text key={d} style={estilos.faixaDia}>
              {d}
            </Text>
          ))}
        </View>
        <View style={estilos.grade}>
          {escala.semanas.map((semana) => (
            <View key={semana[0].data} style={estilos.semana}>
              {semana.map((d) => (
                <Celula key={d.data} d={d} tipo={escala.tipografia} />
              ))}
            </View>
          ))}
        </View>
        <Rodape aviso={escala.aviso} geradoEm={escala.geradoEm} />
      </Page>
    </Document>
  );
}
