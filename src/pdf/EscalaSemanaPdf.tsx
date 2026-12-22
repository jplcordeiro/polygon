import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { DiaEscala, EscalaSemana, SaidaEscala, Tipografia } from "../lib/escala";
import type { Periodo } from "../lib/types";
import {
  BORDA,
  COR,
  LARGURA_SEMANA,
  MATIZ,
  PADDING_SEMANA as PADDING,
  base,
  rotuloTerritorios,
  semLetraSozinha,
} from "./estilo";
import { registrarFontes } from "./fontes";
import { Rodape } from "./Rodape";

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
  semana: {
    marginBottom: 6,
    borderTopWidth: BORDA,
    borderLeftWidth: BORDA,
    borderColor: COR.line,
  },
  linha: { flexDirection: "row" },
  celula: {
    flex: 1,
    borderRightWidth: BORDA,
    borderBottomWidth: BORDA,
    borderColor: COR.line,
    paddingHorizontal: PADDING,
    paddingTop: 4,
    paddingBottom: 8,
  },
  celulaDaTarde: {
    borderTopWidth: 1.2,
    borderTopColor: "#ffffff",
    paddingTop: 5,
  },
  celulaVazia: { backgroundColor: COR.mist },
  dia: {
    fontSize: 22,
    fontWeight: 700,
    color: COR.ink,
    textAlign: "center",
    lineHeight: 1.05,
    marginBottom: 3,
  },
  saidaSeguinte: { marginTop: 7 },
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
    <View style={primeira ? {} : estilos.saidaSeguinte}>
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

function Celula({
  d,
  periodo,
  tipo,
}: {
  d: DiaEscala;
  periodo: Periodo;
  tipo: Tipografia;
}) {
  const daTarde = periodo === "tarde";
  if (!d.doMes)
    return (
      <View style={[estilos.celula, estilos.celulaVazia, daTarde ? estilos.celulaDaTarde : {}]} />
    );
  const saidas = d.saidas.filter((s) => s.periodo === periodo);
  return (
    <View
      style={[
        estilos.celula,
        { backgroundColor: MATIZ[d.diaDaSemana] },
        daTarde ? estilos.celulaDaTarde : {},
      ]}
    >
      {!daTarde && <Text style={estilos.dia}>{d.dia}</Text>}
      {saidas.map((s, i) => (
        <Saida key={`${s.periodo}-${i}`} s={s} tipo={tipo} primeira={i === 0} />
      ))}
    </View>
  );
}

function Semana({ semana, tipo }: { semana: DiaEscala[]; tipo: Tipografia }) {
  const temTarde = semana.some((d) => d.saidas.some((s) => s.periodo === "tarde"));
  return (
    <View style={estilos.semana}>
      <View style={estilos.linha}>
        {semana.map((d) => (
          <Celula key={d.data} d={d} periodo="manha" tipo={tipo} />
        ))}
      </View>
      {temTarde && (
        <View style={estilos.linha}>
          {semana.map((d) => (
            <Celula key={d.data} d={d} periodo="tarde" tipo={tipo} />
          ))}
        </View>
      )}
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
        {escala.semanas.map((semana) => (
          <Semana key={semana[0].data} semana={semana} tipo={escala.tipografia} />
        ))}
        <Rodape aviso={escala.aviso} geradoEm={escala.geradoEm} />
      </Page>
    </Document>
  );
}
