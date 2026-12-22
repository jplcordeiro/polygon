import { Text, View } from "@react-pdf/renderer";
import { base } from "./estilo";

export function Rodape({ aviso }: { aviso: string }) {
  return (
    <View style={base.pe}>
      <View style={base.avisos}>
        {aviso !== "" && (
          <>
            <Text style={base.avisosRotulo}>Avisos do mês</Text>
            <Text style={base.avisosTexto}>{aviso}</Text>
          </>
        )}
      </View>
    </View>
  );
}
