import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { COR } from "./estilo";

const estilos = StyleSheet.create({
  faixa: {
    backgroundColor: COR.jwblue,
    alignItems: "center",
    paddingTop: 8,
    paddingBottom: 8,
    marginBottom: 10,
  },
  assunto: {
    fontWeight: 700,
    letterSpacing: 1.5,
    color: COR.celeste,
    textTransform: "uppercase",
    textAlign: "center",
    lineHeight: 1.1,
  },
  mes: {
    fontWeight: 700,
    letterSpacing: 1,
    color: "#ffffff",
    textTransform: "uppercase",
    textAlign: "center",
    lineHeight: 1.05,
  },
});

export function Cabecalho({
  assunto,
  mes,
  tamanho,
}: {
  assunto: string;
  mes: string;
  tamanho: number;
}) {
  return (
    <View style={estilos.faixa}>
      <Text style={[estilos.assunto, { fontSize: tamanho * 0.55 }]}>{assunto}</Text>
      <Text style={[estilos.mes, { fontSize: tamanho }]}>{mes}</Text>
    </View>
  );
}
