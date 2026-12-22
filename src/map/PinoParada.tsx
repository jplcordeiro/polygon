import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

const LETRAS_DO_ROTULO = 20;

function rotuloDe(observacao: string): string {
  return observacao.length <= LETRAS_DO_ROTULO
    ? observacao
    : `${observacao.slice(0, LETRAS_DO_ROTULO - 2).trimEnd()}…`;
}

export function PinoParada({
  observacao,
  clicavel = false,
}: {
  observacao: string | null;
  clicavel?: boolean;
}) {
  return (
    <div
      aria-label={observacao ? `Ponto de parada: ${observacao}` : "Ponto de parada"}
      className={cn("relative grid place-items-center", clicavel && "cursor-pointer")}
    >
      <div className="grid size-6 place-items-center rounded-full border-2 border-white bg-ocre text-white shadow-card">
        <MapPin className="size-3.5" aria-hidden="true" />
      </div>
      {observacao && (
        <span
          aria-hidden="true"
          className="absolute left-full top-1/2 ml-1 -translate-y-1/2 whitespace-nowrap rounded-md border border-ocre/25 bg-white/95 px-1.5 py-0.5 text-[0.75rem] font-semibold leading-tight text-ocre shadow-card"
        >
          {rotuloDe(observacao)}
        </span>
      )}
    </div>
  );
}
