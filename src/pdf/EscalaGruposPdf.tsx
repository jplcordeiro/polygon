import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { DiaDeGrupos, EscalaGrupos, SaidaEscala, Tipografia } from "../lib/escala";
import { DIA_SEMANA, PLURAL_DOS_GRUPOS } from "../lib/saidas";
import {
  BORDA,
  COR,
  LARGURA_GRUPOS,
  PADDING_GRUPOS as PADDING,
  base,
  rotuloTerritorios,
  semLetraSozinha,
} from "./estilo";
import { registrarFontes } from "./fontes";
import { Rodape } from "./Rodape";

const estilos = StyleSheet.create({
  dia: {
    marginBottom: 8,
    borderTopWidth: BORDA,
    borderLeftWidth: BORDA,
    borderColor: COR.line,
  },
  faixa: {
    backgroundColor: COR.celeste,
    paddingVertical: 4,
    paddingHorizontal: PADDING,
  },
  faixaTexto: {
    fontSize: 18,
    fontWeight: 700,
    letterSpacing: 1.2,
    color: COR.jwblue,
    textTransform: "uppercase",
    lineHeight: 1.05,
  },
  linha: { flexDirection: "row" },
  celula: {
    flex: 1,
    borderRightWidth: BORDA,
    borderBottomWidth: BORDA,
    borderColor: COR.line,
    backgroundColor: COR.celesteWash,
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
      {s.dirigente && (
        <Text style={[base.dirigente, estilos.espaco, { fontSize: tipo.dirigente }]}>
          {s.dirigente}
        </Text>
      )}
    </>
  );
}

function Dia({ d, nome, tipo }: { d: DiaDeGrupos; nome: string; tipo: Tipografia }) {
  return (
    <View style={estilos.dia}>
      <View style={estilos.faixa}>
        <Text style={estilos.faixaTexto}>{`${nome} ${d.dia}`}</Text>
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

export function EscalaGruposPdf({ escala }: { escala: EscalaGrupos }) {
  registrarFontes();
  const plural = PLURAL_DOS_GRUPOS[escala.diaDosGrupos];
  return (
    <Document title={`Saídas de campo — ${plural} — ${escala.titulo}`}>
      <Page size={{ width: LARGURA_GRUPOS }} wrap={false} style={base.pagina}>
        <View style={base.cabecalho}>
          <Text style={base.rotulo}>{`Saídas de campo · ${plural}`}</Text>
          <Text style={base.mes}>{escala.titulo}</Text>
        </View>
        {escala.dias.map((d) => (
          <Dia
            key={d.data}
            d={d}
            nome={DIA_SEMANA[escala.diaDosGrupos]}
            tipo={escala.tipografia}
          />
        ))}
        <Rodape aviso={escala.aviso} />
      </Page>
    </Document>
  );
}
