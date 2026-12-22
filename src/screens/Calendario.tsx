import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, FileUp, ImageDown, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  diaDaSemana,
  diaDe,
  DIA_SEMANA,
  excluirSaida,
  gradeDoMes,
  iso,
  listSaidas,
  locaisUsados,
  MES_NOME,
  mesVizinho,
  mesmoMes,
  notaDoMes,
  saidasDoDia,
  salvarNota,
  type Mes,
} from "../lib/saidas";
import { listTerritorios, quadrasDe } from "../lib/territorios";
import { listMarcas, marcasDaRodada, type Marca } from "../lib/quadras";
import { comRodada, listRodadas } from "../lib/rodadas";
import type { Rodada } from "../lib/types";
import { listNomesPublicadores } from "../lib/publicadores";
import { useAdmin, useConta } from "../auth/papel";
import { escalaDaSemana, escalaDosDomingos } from "../lib/escala";
import type { Publicador, Saida, Territorio } from "../lib/types";
import { TerritorioGlyph } from "./TerritorioGlyph";
import { SaidaForm } from "./SaidaForm";
import { ImportarEscala } from "./ImportarEscala";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

const ABREV_DIA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

const WASH = [
  "bg-dia-0",
  "bg-dia-1",
  "bg-dia-2",
  "bg-dia-3",
  "bg-dia-4",
  "bg-dia-5",
  "bg-dia-6",
];

function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

export function Calendario() {
  const admin = useAdmin();
  const conta = useConta();
  const hoje = hojeISO();
  const [mes, setMes] = useState<Mes>(() => {
    const d = new Date();
    return { ano: d.getFullYear(), mes: d.getMonth() + 1 };
  });
  const [saidas, setSaidas] = useState<Saida[]>([]);
  const [territorios, setTerritorios] = useState<Territorio[]>([]);
  const [publicadores, setPublicadores] = useState<Publicador[]>([]);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [rodadas, setRodadas] = useState<Rodada[]>([]);
  const [nota, setNota] = useState("");
  const [notaSalva, setNotaSalva] = useState("");
  const [diaAberto, setDiaAberto] = useState<string | null>(null);
  const [editando, setEditando] = useState<Saida | "nova" | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [gerando, setGerando] = useState<"semana" | "domingos" | null>(null);
  const [importando, setImportando] = useState(false);

  const grade = gradeDoMes(mes);

  async function carregar() {
    const [s, t, p, n, m, r] = await Promise.all([
      listSaidas(iso(mes, 1), iso({ ano: mes.ano, mes: mes.mes + 1 }, 0)),
      listTerritorios(),
      listNomesPublicadores(),
      notaDoMes(mes),
      listMarcas(),
      listRodadas(),
    ]);
    setSaidas(s);
    setTerritorios(t);
    setPublicadores(p);
    setNota(n);
    setNotaSalva(n);
    setMarcas(m);
    setRodadas(r);
  }

  useEffect(() => {
    setCarregando(true);
    carregar().finally(() => setCarregando(false));
  }, [mes]);

  const territorioDe = (id: string) => territorios.find((t) => t.id === id);
  const meuPublicador = publicadores.find((p) => conta && p.user_id === conta)?.id;
  const ehMinha = (s: Saida) => !!meuPublicador && s.publicador_id === meuPublicador;
  const nomePub = (id: string | null) =>
    id ? (publicadores.find((p) => p.id === id)?.nome ?? "?") : null;
  const locais = locaisUsados(saidas);

  async function gravarNota() {
    if (nota.trim() === notaSalva.trim()) return;
    try {
      await salvarNota(mes, nota);
      setNotaSalva(nota.trim());
      toast.success("Aviso do mês salvo.");
    } catch {
      toast.error("Não foi possível salvar o aviso. Tente novamente.");
    }
  }

  async function compartilhar(qual: "semana" | "domingos", gerarPdf: () => Promise<Blob>) {
    setGerando(qual);
    try {
      const { pdfParaPng, entregar } = await import("../pdf/imagem");
      const png = await pdfParaPng(await gerarPdf());
      const mm = String(mes.mes).padStart(2, "0");
      await entregar(
        new File([png], `escala-${qual}-${mes.ano}-${mm}.png`, { type: "image/png" }),
      );
    } catch {
      toast.error("Não foi possível gerar a imagem.");
    } finally {
      setGerando(null);
    }
  }

  const imagemDaSemana = () =>
    compartilhar("semana", async () => {
      const [{ pdf }, { EscalaSemanaPdf }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("../pdf/EscalaSemanaPdf"),
      ]);
      const escala = escalaDaSemana(mes, saidas, territorios, publicadores, nota);
      return pdf(<EscalaSemanaPdf escala={escala} />).toBlob();
    });

  const imagemDosDomingos = () =>
    compartilhar("domingos", async () => {
      const [{ pdf }, { EscalaDomingosPdf }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("../pdf/EscalaDomingosPdf"),
      ]);
      const escala = escalaDosDomingos(mes, saidas, territorios, publicadores, nota);
      return pdf(<EscalaDomingosPdf escala={escala} />).toBlob();
    });

  async function excluir(s: Saida) {
    try {
      await excluirSaida(s.id);
      toast.success("Saída excluída.");
      await carregar();
    } catch {
      toast.error("Não foi possível excluir a saída. Tente novamente.");
    }
  }

  function fecharDia() {
    setDiaAberto(null);
    setEditando(null);
  }

  const diasComSaida = grade.filter(
    (d) => mesmoMes(d, mes) && saidasDoDia(saidas, d).length > 0,
  );
  const proximoDia = mesmoMes(hoje, mes)
    ? diasComSaida.find((d) => d >= hoje)
    : undefined;
  const proximoDiaRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!carregando) proximoDiaRef.current?.scrollIntoView({ block: "start" });
  }, [carregando]);

  function Territorios({ s, tamanho }: { s: Saida; tamanho: "selo" | "texto" }) {
    if (s.territorio_ids.length === 0) return null;
    if (tamanho === "texto") {
      return (
        <span className="pointer-events-auto flex flex-wrap justify-center gap-1">
          {s.territorio_ids.map((id) => {
            const t = territorioDe(id);
            if (!t) return null;
            return (
              <Link
                key={id}
                to={`/campo/${t.id}`}
                state={{ voltar: "calendario" }}
                className="rounded bg-white/75 px-1.5 font-escala-mono text-[0.72rem] font-medium tabular-nums text-jwblue-deep transition-colors hover:bg-white"
                title={`Abrir o mapa do território ${t.numero}`}
              >
                {t.numero}
              </Link>
            );
          })}
        </span>
      );
    }
    return (
      <span className="flex gap-1.5">
        {s.territorio_ids.map((id) => {
          const t = territorioDe(id);
          if (!t) return null;
          return (
            <Link
              key={id}
              to={`/campo/${t.id}`}
                state={{ voltar: "calendario" }}
              aria-label={`Abrir o mapa do território ${t.numero}`}
              className="grid w-9 justify-items-center gap-0.5 text-jwblue"
            >
              <span className="h-9 w-9 rounded-md bg-white/70 p-0.5">
                <TerritorioGlyph limites={t.limites} />
              </span>
              <span className="font-escala-mono text-[0.68rem] font-medium tabular-nums text-ink-soft">
                {t.numero}
              </span>
            </Link>
          );
        })}
      </span>
    );
  }

  function QuadrasDaSaida({ s }: { s: Saida }) {
    if ((!admin && !meuPublicador) || s.territorio_ids.length === 0) return null;
    return (
      <ul className="grid gap-1 border-t border-line pt-2.5">
        {s.territorio_ids.map((id) => {
          const t = territorioDe(id);
          if (!t) return null;
          const total = quadrasDe(t.limites).length;
          const feitas = marcasDaRodada(comRodada(t, rodadas), marcas).filter(
            (m) => m.saida_id === s.id,
          ).length;
          return (
            <li key={id}>
              <Link
                to={`/saida/${s.id}/territorio/${t.id}`}
                className="flex items-center gap-2 rounded-lg px-1.5 py-1.5 text-[0.85rem] text-ink transition-colors hover:bg-mist"
              >
                <span className="font-mono font-medium tabular-nums text-jwblue-deep">
                  Nº {t.numero}
                </span>
                <span className="flex-1 truncate text-ink-soft">
                  {total === 0
                    ? "sem quadras desenhadas"
                    : `${feitas} de ${total} quadras marcadas neste dia`}
                </span>
                <ChevronRight className="size-4 flex-none text-ink-faint" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }

  function Eyebrow({ s }: { s: Saida }) {
    if (s.periodo === "manha") return null;
    return (
      <span className="font-escala-mono text-[0.66rem] font-medium uppercase tracking-[0.06em] text-ink-faint">
        tarde
      </span>
    );
  }

  function ResumoSaida({ s, className }: { s: Saida; className: string }) {
    return (
    <div
      className={cn("grid content-start gap-0.5 border-white/70 leading-[1.2] first:border-0", className)}
    >
      <Eyebrow s={s} />
      {s.local && (
        <span className="text-[0.86rem] font-bold leading-[1.15] tracking-[-0.005em] text-jwblue-deep">
          {s.local}
        </span>
      )}
      <span
        className={cn(
          "text-[0.76rem]",
          s.publicador_id
            ? "font-medium text-ink"
            : "italic text-ocre",
        )}
      >
        {nomePub(s.publicador_id) ?? "a definir"}
      </span>
      <Territorios s={s} tamanho="texto" />
      {s.observacao && (
        <span className="text-[0.7rem] italic text-ink-soft">
          {s.observacao}
        </span>
      )}
    </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-300 gap-[clamp(16px,3vw,26px)] px-[clamp(12px,3vw,32px)] pt-[clamp(16px,4vw,36px)] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div className="nao-imprime flex flex-wrap items-center gap-2">
          {admin && (
            <>
              <Button size="sm" onClick={imagemDaSemana} disabled={gerando !== null}>
                <ImageDown aria-hidden="true" />
                {gerando === "semana" ? "Gerando…" : "Imagem da semana"}
              </Button>
              <Button size="sm" onClick={imagemDosDomingos} disabled={gerando !== null}>
                <ImageDown aria-hidden="true" />
                {gerando === "domingos" ? "Gerando…" : "Imagem dos domingos"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setImportando(true)}>
                <FileUp aria-hidden="true" />
                Importar escala
              </Button>
            </>
          )}
          <div className="flex items-center rounded-lg border border-line bg-white">
            <Button
              variant="ghost"
              size="sm"
              aria-label="Mês anterior"
              onClick={() => setMes(mesVizinho(mes, -1))}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="border-x border-line text-ink-soft"
              onClick={() => {
                const d = new Date();
                setMes({ ano: d.getFullYear(), mes: d.getMonth() + 1 });
              }}
            >
              Hoje
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Próximo mês"
              onClick={() => setMes(mesVizinho(mes, 1))}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="ml-auto text-right">
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-ink-soft">
            Saídas de campo
          </p>
          <h1 className="mt-1 font-escala text-[clamp(1.6rem,4vw,2.2rem)] font-bold leading-none tracking-[-0.02em] text-jwblue-deep">
            {MES_NOME[mes.mes - 1]}{" "}
            <span className="font-escala-mono tabular-nums text-ink-faint">{mes.ano}</span>
          </h1>
        </div>
      </header>

      {carregando ? (
        <div
          role="status"
          aria-label="Carregando calendário"
          className="grid h-96 animate-pulse rounded-xl bg-mist"
        />
      ) : (
        <>
          <div className="hidden grid-cols-6 gap-px overflow-hidden rounded-xl border border-line bg-line font-escala shadow-card sm:grid">
            {ABREV_DIA.slice(1).map((d) => (
              <div
                key={d}
                className="bg-white px-2 py-1.5 text-center text-[0.68rem] font-bold uppercase tracking-[0.12em] text-ink-soft"
              >
                {d}
              </div>
            ))}

            {grade.filter((data) => diaDaSemana(data) !== 0).map((data) => {
              const dow = diaDaSemana(data);
              if (!mesmoMes(data, mes))
                return <div key={data} className="min-h-30 bg-mist" />;

              const doDia = saidasDoDia(saidas, data);
              const ehHoje = data === hoje;
              return (
                <div
                  key={data}
                  className={cn(
                    "relative flex min-h-30 flex-col",
                    WASH[dow],
                    ehHoje && "ring-2 ring-inset ring-jwblue",
                  )}
                >
                  <button
                    type="button"
                    className="nao-imprime absolute inset-0 cursor-pointer"
                    aria-label={`Saídas de ${diaDe(data)} de ${MES_NOME[Number(data.split("-")[1]) - 1]}`}
                    onClick={() => setDiaAberto(data)}
                  />
                  <span
                    className={cn(
                      "pointer-events-none relative px-1.5 pt-1 text-right font-escala-mono text-[0.78rem] font-semibold tabular-nums",
                      ehHoje ? "text-jwblue-deep" : "text-ink-soft",
                    )}
                  >
                    {diaDe(data)}
                  </span>

                  <div className="pointer-events-none relative grid gap-1.5 px-1.5 pb-1.5 text-center">
                    {doDia.map((s) => (
                      <ResumoSaida key={s.id} s={s} className="border-t pt-1.5 first:pt-0" />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <section
            aria-labelledby="domingos"
            className="hidden overflow-hidden rounded-xl border border-line bg-line font-escala shadow-card sm:grid sm:gap-px"
          >
            <h2
              id="domingos"
              className="bg-white px-3 py-1.5 text-[0.68rem] font-bold uppercase tracking-[0.12em] text-ocre"
            >
              Domingos
            </h2>
            {grade
              .filter((data) => diaDaSemana(data) === 0 && mesmoMes(data, mes))
              .map((data) => {
                const doDia = saidasDoDia(saidas, data);
                const ehHoje = data === hoje;
                return (
                  <div
                    key={data}
                    className={cn(
                      "relative flex items-stretch",
                      WASH[0],
                      ehHoje && "ring-2 ring-inset ring-jwblue",
                    )}
                  >
                    <button
                      type="button"
                      className="nao-imprime absolute inset-0 cursor-pointer"
                      aria-label={`Saídas de ${diaDe(data)} de ${MES_NOME[Number(data.split("-")[1]) - 1]}`}
                      onClick={() => setDiaAberto(data)}
                    />
                    <span
                      className={cn(
                        "pointer-events-none relative grid w-16 flex-none place-items-center border-r border-white/70 font-escala-mono text-2xl font-bold tabular-nums",
                        ehHoje ? "text-jwblue-deep" : "text-ocre",
                      )}
                    >
                      {diaDe(data)}
                    </span>
                    <div className="pointer-events-none relative grid flex-1 grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-x-3 gap-y-2 px-3 py-2.5 text-center">
                      {doDia.length === 0 ? (
                        <span className="self-center text-left text-[0.76rem] italic text-ink-soft">
                          Sem saídas
                        </span>
                      ) : (
                        doDia.map((s) => (
                          <ResumoSaida key={s.id} s={s} className="border-l pl-3 first:pl-0" />
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
          </section>

          <ol className="grid gap-2.5 font-escala sm:hidden">
            {diasComSaida.length === 0 ? (
              <p className="py-6 text-center text-[0.9rem] text-ink-soft">
                {admin
                  ? "Nenhuma saída neste mês. Toque em “Adicionar saída” para começar."
                  : "Nenhuma saída marcada neste mês."}
              </p>
            ) : (
              diasComSaida.map((data) => {
                const dow = diaDaSemana(data);
                const ehHoje = data === hoje;
                return (
                  <li
                    key={data}
                    ref={data === proximoDia ? proximoDiaRef : undefined}
                    className={cn(
                      "scroll-mt-3 overflow-hidden rounded-xl border bg-white shadow-card",
                      ehHoje ? "border-jwblue" : "border-line",
                    )}
                  >
                    <div
                      className={cn("flex items-baseline gap-2 px-3.5 py-2", WASH[dow])}
                    >
                      <span className="font-escala-mono text-lg font-bold leading-none tabular-nums text-ink">
                        {diaDe(data)}
                      </span>
                      <span className="text-[0.7rem] font-bold uppercase tracking-[0.12em] text-ink-soft">
                        {DIA_SEMANA[dow]}
                      </span>
                      {ehHoje && (
                        <span className="ml-auto text-[0.68rem] font-bold uppercase tracking-widest text-jwblue-deep">
                          hoje
                        </span>
                      )}
                    </div>
                    <ul>
                      {saidasDoDia(saidas, data).map((s) => (
                        <li
                          key={s.id}
                          className={cn(
                            "flex items-center gap-3 border-t border-line px-3.5 py-3 first:border-0",
                            ehMinha(s) && "border-l-4 border-l-jwblue bg-jwblue-wash",
                          )}
                        >
                          <div className="grid min-w-0 flex-1 gap-0.5">
                            <Eyebrow s={s} />
                            {s.local && (
                              <span className="text-[1rem] font-bold leading-[1.2] tracking-[-0.005em] text-jwblue-deep">
                                {s.local}
                              </span>
                            )}
                            <span
                              className={cn(
                                "text-[0.86rem]",
                                s.publicador_id
                                  ? "font-medium text-ink"
                                  : "italic text-ocre",
                              )}
                            >
                              {nomePub(s.publicador_id) ?? "dirigente a definir"}
                              {ehMinha(s) && (
                                <span className="ml-2 rounded bg-jwblue px-1.5 py-0.5 text-[0.7rem] font-semibold text-white">
                                  você dirige
                                </span>
                              )}
                            </span>
                            {s.observacao && (
                              <span className="text-[0.78rem] italic text-ink-soft">
                                {s.observacao}
                              </span>
                            )}
                          </div>
                          <Territorios s={s} tamanho="selo" />
                          <button
                            type="button"
                            aria-label={`Abrir saída de ${diaDe(data)}`}
                            onClick={() => setDiaAberto(data)}
                            className="nao-imprime -mr-1 grid size-9 flex-none place-items-center rounded-lg text-ink-faint hover:bg-mist hover:text-jwblue"
                          >
                            <ChevronRight className="size-4" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })
            )}
          </ol>

          <section className={cn("grid gap-2", !admin && !nota && "hidden")}>
            <h2 className="text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-ink-soft">
              Avisos do mês
            </h2>
            <Textarea
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              onBlur={gravarNota}
              readOnly={!admin}
              rows={2}
              placeholder="Todos os domingos temos duas saídas, em locais diferentes."
              className="resize-y border-line bg-white text-[0.88rem] print:border-0 print:bg-transparent print:p-0"
            />
          </section>
        </>
      )}

      {admin && (
        <div className="nao-imprime pointer-events-none sticky bottom-[calc(1rem+env(safe-area-inset-bottom))] z-20 flex justify-center sm:hidden">
          <Button
            size="lg"
            className="pointer-events-auto shadow-card"
            onClick={() => {
              setDiaAberto(hoje);
              setEditando("nova");
            }}
          >
            <Plus aria-hidden="true" />
            Adicionar saída
          </Button>
        </div>
      )}

      <Sheet open={diaAberto !== null} onOpenChange={(v) => !v && fecharDia()}>
        <SheetContent
          side="right"
          className="w-full gap-0 overflow-y-auto sm:max-w-lg"
          aria-describedby={undefined}
        >
          {diaAberto && (
            <>
              <SheetHeader className="border-b border-line">
                <SheetTitle className="text-jwblue-deep">
                  {DIA_SEMANA[diaDaSemana(diaAberto)]}, {diaDe(diaAberto)} de{" "}
                  {MES_NOME[Number(diaAberto.split("-")[1]) - 1]}
                </SheetTitle>
                <SheetDescription>
                  {editando === "nova"
                    ? "Nova saída"
                    : editando
                      ? "Editando uma saída"
                      : `${saidasDoDia(saidas, diaAberto).length} saída(s) neste dia`}
                </SheetDescription>
              </SheetHeader>

              <div className="p-4">
                {editando ? (
                  <SaidaForm
                    data={diaAberto}
                    saida={editando === "nova" ? undefined : editando}
                    territorios={territorios}
                    publicadores={publicadores}
                    locais={locais}
                    onPronto={async () => {
                      setEditando(null);
                      await carregar();
                    }}
                    onCancelar={() => setEditando(null)}
                  />
                ) : (
                  <div className="grid gap-3">
                    {saidasDoDia(saidas, diaAberto).map((s) => (
                      <div
                        key={s.id}
                        className="grid gap-2 rounded-xl border border-line bg-white p-3.5 shadow-card"
                      >
                        <div className="flex items-start gap-3">
                          <div className="grid min-w-0 flex-1 gap-0.5">
                            <span className="font-mono text-[0.68rem] uppercase tracking-[0.06em] text-ink-faint">
                              {s.periodo === "manha" ? "manhã" : "tarde"}
                            </span>
                            <span className="text-[0.95rem] font-semibold text-jwblue-deep">
                              {s.local ?? "Sem ponto de encontro"}
                            </span>
                            <span
                              className={cn(
                                "text-[0.88rem]",
                                s.publicador_id ? "text-ink" : "italic text-ocre",
                              )}
                            >
                              {nomePub(s.publicador_id) ?? "dirigente a definir"}
                            </span>
                            {s.observacao && (
                              <span className="text-[0.8rem] italic text-ink-soft">
                                {s.observacao}
                              </span>
                            )}
                          </div>
                          <Territorios s={s} tamanho="selo" />
                        </div>

                        <QuadrasDaSaida s={s} />

                        {admin && (
                          <div className="flex gap-2 border-t border-line pt-2.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setEditando(s)}
                            >
                              Editar
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-ink-soft hover:text-destructive"
                                >
                                  <Trash2 aria-hidden="true" />
                                  Excluir
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Excluir esta saída?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Esta ação não pode ser desfeita. As outras saídas do
                                    mês não são afetadas.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                  <AlertDialogAction
                                    variant="destructive"
                                    onClick={() => excluir(s)}
                                  >
                                    Excluir
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        )}
                      </div>
                    ))}

                    {admin && (
                      <Button variant="outline" onClick={() => setEditando("nova")}>
                        <Plus aria-hidden="true" />
                        Adicionar saída
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {admin && (
        <ImportarEscala
          aberto={importando}
          mes={mes}
          publicadores={publicadores}
          territorios={territorios}
          existentes={saidas}
          onFechar={() => setImportando(false)}
          onImportado={carregar}
        />
      )}
    </div>
  );
}
