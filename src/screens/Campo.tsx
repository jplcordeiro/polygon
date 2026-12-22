import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { BaseMap } from "../map/BaseMap";
import { TerritorioPolygon, type EstadoQuadra } from "../map/TerritorioPolygon";
import { listTerritorios, boundsDeTerritorios } from "../lib/territorios";
import {
  historicoDaQuadra,
  listMarcas,
  listParadas,
  paradaAtualDe,
  quadrasFeitasDe,
} from "../lib/quadras";
import type { Marca, Parada } from "../lib/quadras";
import { comRodada, listRodadas } from "../lib/rodadas";
import { listNomesPublicadores } from "../lib/publicadores";
import { inicioDe, useAdmin } from "../auth/papel";
import type { Publicador, Rodada, Territorio } from "../lib/types";
import { Button } from "@/components/ui/button";
import { RadarLoader } from "../components/RadarLoader";

export function Campo() {
  const admin = useAdmin();
  const doCalendario = useLocation().state?.voltar === "calendario";
  const voltarPara = doCalendario ? "/calendario" : inicioDe(admin);
  const voltarRotulo = doCalendario ? "Calendário" : admin ? "Territórios" : "Mapa";
  const { id } = useParams();
  const [t, setT] = useState<Territorio | null>(null);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [paradas, setParadas] = useState<Parada[]>([]);
  const [publicadores, setPublicadores] = useState<Publicador[]>([]);
  const [rodadas, setRodadas] = useState<Rodada[]>([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    setCarregando(true);
    Promise.all([
      listTerritorios(),
      listMarcas(),
      listParadas(),
      listNomesPublicadores(),
      listRodadas(),
    ])
      .then(([todos, marcadas, paradasList, pubs, rods]) => {
        setT(todos.find((x) => x.id === id) ?? null);
        setMarcas(marcadas);
        setParadas(paradasList);
        setPublicadores(pubs);
        setRodadas(rods);
      })
      .finally(() => setCarregando(false));
  }, [id]);

  if (carregando) return <RadarLoader texto="Abrindo o território…" />;
  if (!t)
    return (
      <div className="grid h-dvh place-items-center bg-paper px-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <svg
            className="h-14 w-14 text-ink-faint"
            viewBox="0 0 100 100"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M20 34 L50 20 L80 34 L80 68 L50 82 L20 68 Z"
              stroke="currentColor"
              strokeWidth="6"
              strokeLinejoin="round"
              strokeDasharray="7 8"
            />
          </svg>
          <div className="grid gap-1">
            <h1 className="text-lg font-semibold text-ink">
              Território não encontrado
            </h1>
            <p className="text-[0.9rem] text-ink-soft">
              Ele pode ter sido excluído ou o link está incorreto.
            </p>
          </div>
          <Button asChild>
            <Link to={voltarPara}>
              {doCalendario ? "Voltar ao calendário" : admin ? "Voltar aos territórios" : "Voltar ao mapa"}
            </Link>
          </Button>
        </div>
      </div>
    );

  const bounds = boundsDeTerritorios([t]);
  const emRodada = comRodada(t, rodadas);
  const paradaAtual = paradaAtualDe(emRodada, marcas, paradas);
  const estados: Record<string, EstadoQuadra> = {};
  for (const quadraId of quadrasFeitasDe(emRodada, marcas)) estados[quadraId] = "feita";
  for (const quadraId of paradaAtual.keys()) estados[quadraId] = "andamento";
  const pinos = [...paradaAtual.values()].flat().map((p) => ({
    id: p.id,
    quadraId: p.quadra_id,
    lng: p.lng,
    lat: p.lat,
    observacao: p.observacao,
  }));

  return (
    <div className="relative h-dvh w-full overflow-hidden">
      <BaseMap showLocation bounds={bounds ?? undefined}>
        {t.limites && (
          <TerritorioPolygon
            limites={t.limites}
            estados={estados}
            paradas={pinos}
            historicoDe={(quadraId) =>
              historicoDaQuadra(t.id, quadraId, marcas, publicadores)
            }
          />
        )}
      </BaseMap>

      <Link
        to={voltarPara}
        className="absolute left-3 top-3 z-10 inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-white/90 px-2.5 text-[0.85rem] font-medium text-ink shadow-card backdrop-blur transition-colors hover:text-jwblue"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {voltarRotulo}
      </Link>
    </div>
  );
}
