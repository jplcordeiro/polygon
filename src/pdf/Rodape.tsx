import { Text, View } from "@react-pdf/renderer";
import { base } from "./estilo";

export function Rodape({ aviso, tamanho }: { aviso: string; tamanho: number }) {
  return (
    <View style={base.pe}>
      <View style={base.avisos}>
        {aviso !== "" && (
          <>
            <Text style={[base.avisosRotulo, { fontSize: tamanho * 0.85 }]}>Avisos do mês</Text>
            <Text style={[base.avisosTexto, { fontSize: tamanho }]}>{aviso}</Text>
          </>
        )}
      </View>
    </View>
  );
}
