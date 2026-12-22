import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, MapPin, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BaseMap } from "../map/BaseMap";
import { TerritorioPolygon, type EstadoQuadra } from "../map/TerritorioPolygon";
import { boundsDeTerritorios, listTerritorios, quadrasDe } from "../lib/territorios";
import {
  desmarcarQuadra,
  historicoDaQuadra,
  limparParada,
  limparParadasDaQuadra,
  listMarcas,
  listParadas,
  bloqueioDeParada,
  marcarQuadra,
  paradaAtualDe,
  pararEm,
  substituidasPor,
  type Marca,
  type Parada,
} from "../lib/quadras";
import { listRodadas, rodadaEm } from "../lib/rodadas";
import { listNomesPublicadores } from "../lib/publicadores";
import { useAdmin } from "../auth/papel";
import { buscarSaida, dataBR, diaDaSemana, DIA_SEMANA } from "../lib/saidas";
import type { Publicador, Rodada, Saida, Territorio } from "../lib/types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { RadarLoader } from "../components/RadarLoader";

type Modo = "feita" | "parada";

interface Rascunho {
  quadraId: string;
  lng: number;
  lat: number;
}

export function MarcarQuadras() {
  const { saidaId, territorioId } = useParams();
  const admin = useAdmin();
  const [saida, setSaida] = useState<Saida | null>(null);
  const [territorio, setTerritorio] = useState<Territorio | null>(null);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [paradas, setParadas] = useState<Parada[]>([]);
  const [publicadores, setPublicadores] = useState<Publicador[]>([]);
  const [rodadas, setRodadas] = useState<Rodada[]>([]);
  const [modo, setModo] = useState<Modo>("feita");
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [nota, setNota] = useState("");
  const [pinoAberto, setPinoAberto] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    if (!saidaId) return;
    setCarregando(true);
    Promise.all([
      buscarSaida(saidaId),
      listTerritorios(),
      listMarcas(),
      listParadas(),
      listNomesPublicadores(),
      listRodadas(),
    ])
      .then(([s, todos, marcadas, paradasList, pubs, rods]) => {
        setSaida(s);
        setTerritorio(todos.find((t) => t.id === territorioId) ?? null);
        setMarcas(marcadas);
        setParadas(paradasList);
        setPublicadores(pubs);
        setRodadas(rods);
      })
      .catch(() => toast.error("Não foi possível abrir a saída. Tente novamente."))
      .finally(() => setCarregando(false));
  }, [saidaId, territorioId]);

  if (carregando) return <RadarLoader texto="Abrindo o território…" />;

  if (!saida || !territorio || !territorio.limites) {
    return (
      <div className="grid h-dvh place-items-center bg-paper px-6">
        <div className="grid justify-items-center gap-4 text-center">
          <h1 className="text-lg font-semibold text-ink">Nada para marcar aqui</h1>
          <p className="text-[0.9rem] text-ink-soft">
            A saída não existe mais, ou este território ainda não tem quadras
            desenhadas.
          </p>
          <Button asChild>
            <Link to="/calendario">Voltar ao calendário</Link>
          </Button>
        </div>
      </div>
    );
  }

  const janela = rodadaEm(territorio.id, saida.data, rodadas);
  const emRodada = { ...territorio, inicio: janela.inicio };
  const naJanela = (data: string) =>
    (!janela.inicio || data >= janela.inicio) && (!janela.fim || data < janela.fim);
  const desteDia = new Map(
    marcas
      .filter((m) => m.territorio_id === territorio.id && m.saida_id === saida.id)
      .map((m) => [m.quadra_id, m]),
  );
  const deOutroDia = new Map(
    marcas
      .filter(
        (m) =>
          m.territorio_id === territorio.id &&
          m.saida_id !== saida.id &&
          naJanela(m.data),
      )
      .map((m) => [m.quadra_id, m]),
  );
  const paradaAtual = paradaAtualDe(emRodada, marcas, paradas);

  const quadras = quadrasDe(territorio.limites);
  const estados: Record<string, EstadoQuadra> = {};
  for (const q of quadras) {
    if (desteDia.has(q.id)) estados[q.id] = "feita";
    else if (deOutroDia.has(q.id)) estados[q.id] = "outra";
    else if (paradaAtual.has(q.id)) estados[q.id] = "andamento";
  }
  const feitas = desteDia.size + deOutroDia.size;
  const concluido = quadras.length > 0 && feitas === quadras.length;
  const pinos = [
    ...[...paradaAtual.values()].flat().map((p) => ({
      id: p.id,
      quadraId: p.quadra_id,
      lng: p.lng,
      lat: p.lat,
      observacao: p.observacao,
    })),
    ...(rascunho ? [{ id: "rascunho", ...rascunho, observacao: null }] : []),
  ];
  const aberto = pinoAberto
    ? [...paradaAtual.values()].flat().find((p) => p.id === pinoAberto)
    : undefined;

  const semParada = (lista: Parada[], quadraId: string) =>
    lista.filter(
      (p) => !(p.territorio_id === territorio.id && p.quadra_id === quadraId),
    );
  const semMarca = (lista: Marca[], quadraId: string) =>
    lista.filter(
      (m) =>
        !(
          m.saida_id === saida.id &&
          m.territorio_id === territorio.id &&
          m.quadra_id === quadraId
        ),
    );

  async function marcarFeita(quadraId: string) {
    if (!saida || !territorio) return;
    const marcada = desteDia.has(quadraId);
    const tinhaPino = paradaAtual.has(quadraId);
    const antesM = marcas;
    const antesP = paradas;
    setMarcas(
      marcada
        ? semMarca(marcas, quadraId)
        : [
            ...marcas,
            {
              saida_id: saida.id,
              territorio_id: territorio.id,
              quadra_id: quadraId,
              data: saida.data,
              local: saida.local,
              publicador_id: saida.publicador_id,
            },
          ],
    );
    if (!marcada && tinhaPino) setParadas(semParada(paradas, quadraId));
    try {
      if (marcada) await desmarcarQuadra(saida.id, territorio.id, quadraId);
      else {
        await marcarQuadra(saida.id, territorio.id, quadraId);
        if (tinhaPino) await limparParadasDaQuadra(territorio.id, quadraId);
        if (feitas + 1 === quadras.length)
          toast.success(`Território Nº ${territorio.numero} concluído nesta rodada.`);
      }
    } catch {
      setMarcas(antesM);
      setParadas(antesP);
      toast.error("Não foi possível salvar a quadra. Tente novamente.");
    }
  }

  async function salvarParada() {
    if (!saida || !territorio || !rascunho) return;
    const { quadraId, lng, lat } = rascunho;
    const observacao = nota.trim() || null;
    const eraFeita = desteDia.has(quadraId);
    const antesM = marcas;
    const antesP = paradas;
    const substituir = substituidasPor(paradas, territorio.id, quadraId, saida.data);
    const provisorio = `provisorio-${Date.now()}`;
    const nova: Parada = {
      id: provisorio,
      observacao,
      created_at: new Date().toISOString(),
      saida_id: saida.id,
      territorio_id: territorio.id,
      quadra_id: quadraId,
      lng,
      lat,
      data: saida.data,
      local: saida.local,
      publicador_id: saida.publicador_id,
    };
    setRascunho(null);
    setNota("");
    setParadas([...paradas.filter((p) => !substituir.includes(p.id)), nova]);
    if (eraFeita) setMarcas(semMarca(marcas, quadraId));
    try {
      const gravada = await pararEm(
        saida.id,
        territorio.id,
        quadraId,
        lng,
        lat,
        observacao,
        substituir,
      );
      setParadas((atuais) =>
        atuais.map((p) => (p.id === provisorio ? { ...p, ...gravada } : p)),
      );
      if (eraFeita) await desmarcarQuadra(saida.id, territorio.id, quadraId);
    } catch {
      setMarcas(antesM);
      setParadas(antesP);
      toast.error("Não foi possível salvar o ponto de parada. Tente novamente.");
    }
  }

  function comecarParada(quadraId: string, lngLat: { lng: number; lat: number }) {
    if (!saida) return;
    const maisNovo = bloqueioDeParada(emRodada, marcas, paradas, quadraId, saida);
    if (maisNovo) {
      toast.info(
        `Esta quadra já tem ponto de parada da saída de ${dataBR(maisNovo.data).slice(0, 5)}.`,
      );
      return;
    }
    setPinoAberto(null);
    setNota("");
    setRascunho({ quadraId, ...lngLat });
  }

  async function aoTocarQuadra(
    quadraId: string,
    lngLat: { lng: number; lat: number },
  ) {
    const jaFeitaEmOutra = deOutroDia.get(quadraId);
    if (jaFeitaEmOutra) {
      toast.info(
        `Esta quadra já foi feita na saída de ${dataBR(jaFeitaEmOutra.data)}.`,
      );
      return;
    }
    if (modo === "feita") await marcarFeita(quadraId);
    else comecarParada(quadraId, lngLat);
  }

  function abrirPino(id: string) {
    if (id === "rascunho" || id.startsWith("provisorio-")) return;
    setRascunho(null);
    setPinoAberto(id);
  }

  async function removerPino(id: string) {
    setPinoAberto(null);
    const antes = paradas;
    setParadas(paradas.filter((p) => p.id !== id));
    try {
      await limparParada(id);
    } catch {
      setParadas(antes);
      toast.error("Não foi possível remover o ponto. Tente novamente.");
    }
  }

  const nomeDia = DIA_SEMANA[diaDaSemana(saida.data)];
  const botaoModo =
    "inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[0.82rem] font-medium transition-colors";

  return (
    <div className="relative h-dvh w-full overflow-hidden">
      <BaseMap bounds={boundsDeTerritorios([territorio]) ?? undefined}>
        <TerritorioPolygon
          limites={territorio.limites}
          estados={estados}
          paradas={pinos}
          onQuadraClick={aoTocarQuadra}
          onParadaClick={abrirPino}
          historicoDe={(quadraId) =>
            historicoDaQuadra(territorio.id, quadraId, marcas, publicadores)
          }
        />
      </BaseMap>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-3">
        <div className="pointer-events-auto mx-auto grid max-w-130 gap-2.5 rounded-xl border border-line bg-white/95 px-3 py-2.5 shadow-card backdrop-blur">
          <div className="flex items-center gap-2.5">
            <Link
              to="/calendario"
              aria-label="Voltar ao calendário"
              className="grid size-9 flex-none place-items-center rounded-lg text-ink-soft transition-colors hover:bg-mist hover:text-jwblue"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
            <div className="grid min-w-0 gap-0.5">
              <span className="text-[0.72rem] font-semibold uppercase tracking-[0.1em] text-ink-soft">
                Marcando {nomeDia}, {dataBR(saida.data)}
              </span>
              <span className="truncate text-[0.95rem] font-semibold text-jwblue-deep">
                Território Nº {territorio.numero}
                {territorio.nome ? ` · ${territorio.nome}` : ""}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-mist p-1">
            <button
              type="button"
              onClick={() => setModo("feita")}
              aria-pressed={modo === "feita"}
              className={cn(
                botaoModo,
                modo === "feita"
                  ? "bg-white text-jwblue-deep shadow-card"
                  : "text-ink-soft",
              )}
            >
              <Check className="size-3.5" aria-hidden="true" /> Feita
            </button>
            <button
              type="button"
              onClick={() => setModo("parada")}
              aria-pressed={modo === "parada"}
              className={cn(
                botaoModo,
                modo === "parada" ? "bg-white text-ocre shadow-card" : "text-ink-soft",
              )}
            >
              <MapPin className="size-3.5" aria-hidden="true" /> Paramos aqui
            </button>
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        {rascunho ? (
          <form
            className="pointer-events-auto mx-auto grid max-w-130 rounded-xl border border-line bg-white/95 shadow-card backdrop-blur gap-3 border-ocre/30 px-3.5 py-3"
            onSubmit={(e) => {
              e.preventDefault();
              void salvarParada();
            }}
          >
            <div className="flex items-center gap-2.5">
              <SeloPino />
              <span className="text-[0.95rem] font-semibold text-ink">Novo ponto de parada</span>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="nota-parada" className="text-[0.82rem] font-medium text-ink-soft">
                Observação (opcional)
              </label>
              <Textarea
                id="nota-parada"
                rows={2}
                maxLength={200}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder="ex.: casa 120"
                className="min-h-14 bg-white text-base"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setRascunho(null);
                  setNota("");
                }}
              >
                Cancelar
              </Button>
              <Button type="submit">Salvar</Button>
            </div>
          </form>
        ) : aberto ? (
          <section
            aria-label="Ponto de parada"
            className="pointer-events-auto mx-auto grid max-w-130 rounded-xl border border-line bg-white/95 shadow-card backdrop-blur gap-3 border-ocre/30 px-3.5 py-3"
          >
            <div className="flex items-center gap-2.5">
              <SeloPino />
              <div className="grid">
                <span className="text-[0.95rem] font-semibold text-ink">Paramos aqui</span>
                <span className="text-[0.78rem] text-ink-soft">
                  Saída de {dataBR(aberto.data).slice(0, 5)}
                </span>
              </div>
            </div>
            {aberto.observacao ? (
              <p className="text-[1.05rem] leading-snug text-ink">{aberto.observacao}</p>
            ) : (
              <p className="text-[0.9rem] italic text-ink-soft">Sem observação</p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={() => setPinoAberto(null)}>
                Fechar
              </Button>
              <Button
                type="button"
                variant="outline"
                className="border-danger/40 text-danger hover:bg-danger/5 hover:text-danger"
                onClick={() => void removerPino(aberto.id)}
              >
                <Trash2 aria-hidden="true" />
                Remover
              </Button>
            </div>
          </section>
        ) : (
          <div className="pointer-events-auto mx-auto grid max-w-130 rounded-xl border border-line bg-white/95 shadow-card backdrop-blur gap-1 px-3.5 py-3 text-center">
            <span className="text-[0.95rem] font-semibold text-ink">
              {feitas} de {quadras.length} quadras feitas nesta rodada
            </span>
            <span className="text-[0.8rem] text-ink-soft">
              {concluido
                ? admin
                  ? "Todas as quadras feitas. A próxima começa em Territórios → Nova rodada em todos."
                  : "Todas as quadras feitas."
                : modo === "feita"
                ? "Toque numa quadra para marcar o que foi feito neste dia."
                : "Toque no mapa onde o grupo parou. Toque num pino para ver ou remover."}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function SeloPino() {
  return (
    <span className="grid size-8 flex-none place-items-center rounded-full border-2 border-white bg-ocre text-white shadow-card">
      <MapPin className="size-4" aria-hidden="true" />
    </span>
  );
}
