import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { DiaDeGrupos, EscalaGrupos, SaidaEscala, Tipografia } from "../lib/escala";
import { DIA_SEMANA, PLURAL_DOS_GRUPOS } from "../lib/saidas";
import {
  COR,
  DIVISA_GRUPOS,
  ESPACO_DO_DIA,
  LARGURA_GRUPOS,
  PADDING_GRUPOS as PADDING,
  base,
  rotuloTerritorios,
  semLetraSozinha,
} from "./estilo";
import { Cabecalho } from "./Cabecalho";
import { registrarFontes } from "./fontes";
import { Rodape } from "./Rodape";

const estilos = StyleSheet.create({
  dia: {
    flexDirection: "row",
    marginBottom: 10,
    borderTopWidth: DIVISA_GRUPOS,
    borderLeftWidth: DIVISA_GRUPOS,
    borderColor: COR.jwblue,
  },
  coluna: {
    flex: 1,
    borderRightWidth: DIVISA_GRUPOS,
    borderBottomWidth: DIVISA_GRUPOS,
    borderColor: COR.jwblue,
  },
  faixa: {
    backgroundColor: COR.celeste,
    paddingVertical: 4,
    paddingHorizontal: PADDING,
  },
  faixaTexto: {
    fontWeight: 700,
    letterSpacing: ESPACO_DO_DIA,
    color: COR.jwblue,
    textTransform: "uppercase",
    textAlign: "center",
    lineHeight: 1.05,
  },
  celula: {
    flexGrow: 1,
    backgroundColor: COR.celesteWash,
    paddingHorizontal: PADDING,
    paddingTop: 7,
    paddingBottom: 9,
  },
  celulaVazia: { backgroundColor: COR.mist },
  grupos: {
    fontWeight: 700,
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
      {s.periodo === "tarde" && <Text style={[base.periodo, { fontSize: tipo.periodo }]}>tarde</Text>}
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
      {d.saidas.map((s, i) => (
        <View key={i} style={estilos.coluna}>
          <View style={estilos.faixa}>
            <Text style={[estilos.faixaTexto, { fontSize: tipo.dia }]}>{`${nome} ${d.dia}`}</Text>
          </View>
          <View style={[estilos.celula, s ? {} : estilos.celulaVazia]}>
            {s && <Saida s={s} tipo={tipo} />}
          </View>
        </View>
      ))}
    </View>
  );
}

export function EscalaGruposPdf({ escala }: { escala: EscalaGrupos }) {
  registrarFontes();
  const plural = PLURAL_DOS_GRUPOS[escala.diaDosGrupos];
  return (
    <Document title={`Saídas de campo — ${plural} — ${escala.titulo}`}>
      <Page size={{ width: LARGURA_GRUPOS }} wrap={false} style={base.pagina}>
        <Cabecalho
          assunto={`Saídas de campo · ${plural}`}
          mes={escala.titulo}
          tamanho={56}
        />
        {escala.dias.map((d) => (
          <Dia
            key={d.data}
            d={d}
            nome={DIA_SEMANA[escala.diaDosGrupos]}
            tipo={escala.tipografia}
          />
        ))}
        <Rodape aviso={escala.aviso} tamanho={escala.tipografia.aviso} />
      </Page>
    </Document>
  );
}
