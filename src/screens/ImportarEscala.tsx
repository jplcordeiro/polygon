import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import {
  associarLinhas,
  associarTerritorios,
  ErroImportacao,
  normalizar,
  lerEscala,
  type Aviso,
  type LinhaConferencia,
} from "../lib/importacao";
import {
  criarSaidas,
  dataBR,
  diaDaSemana,
  diaDe,
  DIA_SEMANA,
  MES_NOME,
  type Mes,
} from "../lib/saidas";
import type { Publicador, Saida, Territorio } from "../lib/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

interface Props {
  aberto: boolean;
  mes: Mes;
  publicadores: Publicador[];
  territorios: Territorio[];
  existentes: Saida[];
  onFechar: () => void;
  onImportado: () => void;
}

type Etapa = "escolher" | "lendo" | "conferir" | "gravando";

interface Linha extends LinhaConferencia {
  territoriosTexto: string;
}

const SEM_PUBLICADOR = "a-definir";

const AVISOS_DE_DATA: Aviso["tipo"][] = ["ja-existe", "data-invalida"];
const ehAvisoDeData = (a: Aviso) => AVISOS_DE_DATA.includes(a.tipo);

const rotuloDa = (l: LinhaConferencia) =>
  `${DIA_SEMANA[diaDaSemana(l.data)].slice(0, 3)} ${String(diaDe(l.data)).padStart(2, "0")} · ${
    l.periodo === "manha" ? "manhã" : "tarde"
  }`;

const tituloDoGrupo = (l: LinhaConferencia, total: number) => {
  const dia = DIA_SEMANA[diaDaSemana(l.data)];
  return `${dia[0].toUpperCase()}${dia.slice(1)}s à tarde — ${total} saídas`;
};

const nomeDoGrupo = (titulo: string) => titulo.split(" — ")[0];

function plural(n: number): string {
  return n === 1 ? "1 saída importada" : `${n} saídas importadas`;
}

function Avisos({ avisos }: { avisos: Aviso[] }) {
  if (avisos.length === 0) return null;
  return (
    <ul className="grid gap-0.5">
      {avisos.map((a, i) => (
        <li key={i} className="flex items-center gap-1 text-[0.78rem] text-ocre">
          <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
          <span>{a.texto}</span>
        </li>
      ))}
    </ul>
  );
}

interface CamposProps {
  rotulo: string;
  linha: Linha;
  publicadores: Publicador[];
  onLocal: (v: string) => void;
  onDirigente: (id: string | null) => void;
  onTerritoriosTexto: (v: string) => void;
  onTerritoriosConfirmados: () => void;
  onObservacao: (v: string) => void;
}

function Campos({
  rotulo,
  linha,
  publicadores,
  onLocal,
  onDirigente,
  onTerritoriosTexto,
  onTerritoriosConfirmados,
  onObservacao,
}: CamposProps) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Input
        aria-label={`Ponto de encontro — ${rotulo}`}
        placeholder="Ponto de encontro"
        value={linha.local ?? ""}
        onChange={(e) => onLocal(e.target.value)}
      />
      <Select
        value={linha.publicador_id ?? SEM_PUBLICADOR}
        onValueChange={(v) => onDirigente(v === SEM_PUBLICADOR ? null : v)}
      >
        <SelectTrigger aria-label={`Dirigente — ${rotulo}`} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={SEM_PUBLICADOR}>A definir</SelectItem>
          {publicadores.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        aria-label={`Territórios — ${rotulo}`}
        placeholder="Territórios (ex.: 6, 12)"
        value={linha.territoriosTexto}
        onChange={(e) => onTerritoriosTexto(e.target.value)}
        onBlur={onTerritoriosConfirmados}
      />
      <Input
        aria-label={`Observação — ${rotulo}`}
        placeholder="Observação"
        value={linha.observacao ?? ""}
        onChange={(e) => onObservacao(e.target.value)}
      />
    </div>
  );
}

export function ImportarEscala({
  aberto,
  mes,
  publicadores,
  territorios,
  existentes,
  onFechar,
  onImportado,
}: Props) {
  const [etapa, setEtapa] = useState<Etapa>("escolher");
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [mesLido, setMesLido] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  const ocupado = etapa === "lendo" || etapa === "gravando";
  const marcadas = linhas.filter((l) => l.marcada);
  const avulsas = linhas.filter((l) => l.grupo === null);
  const grupos = [...new Set(linhas.flatMap((l) => (l.grupo ? [l.grupo] : [])))].map(
    (g) => linhas.filter((l) => l.grupo === g),
  );
  const mesDivergente =
    mesLido !== null && !normalizar(mesLido).includes(normalizar(MES_NOME[mes.mes - 1]));

  function fechar() {
    if (ocupado) return;
    setEtapa("escolher");
    setLinhas([]);
    setMesLido(null);
    onFechar();
  }

  async function ler(arquivo: File | undefined) {
    if (!arquivo) return;
    setEtapa("lendo");
    try {
      const leitura = await lerEscala(arquivo, mes);
      const associadas = associarLinhas(leitura, mes, publicadores, territorios, existentes);
      setLinhas(
        associadas.map((l) => ({
          ...l,
          territoriosTexto: l.lido.territorios.join(", "),
        })),
      );
      setMesLido(leitura.mesLido);
      setEtapa("conferir");
    } catch (erro) {
      toast.error(
        erro instanceof ErroImportacao
          ? erro.message
          : "Não foi possível ler a escala. Tente novamente.",
      );
      setTentativa((t) => t + 1);
      setEtapa("escolher");
    }
  }

  function atualizar(chaves: string[], mudar: (l: Linha) => Linha) {
    setLinhas((atuais) => atuais.map((l) => (chaves.includes(l.chave) ? mudar(l) : l)));
  }

  function camposPara(alvo: Linha[]) {
    const chaves = alvo.map((l) => l.chave);
    return {
      onLocal: (v: string) => atualizar(chaves, (l) => ({ ...l, local: v || null })),
      onDirigente: (id: string | null) =>
        atualizar(chaves, (l) => ({
          ...l,
          publicador_id: id,
          avisos: l.avisos.filter((a) => !a.tipo.startsWith("dirigente")),
        })),
      onTerritoriosTexto: (v: string) =>
        atualizar(chaves, (l) => ({ ...l, territoriosTexto: v })),
      onTerritoriosConfirmados: () =>
        atualizar(chaves, (l) => {
          const r = associarTerritorios(l.territoriosTexto.split(/[,;\s]+/), territorios);
          return {
            ...l,
            territorio_ids: r.territorio_ids,
            avisos: [
              ...l.avisos.filter((a) => a.tipo !== "territorio-nao-encontrado"),
              ...r.avisos,
            ],
          };
        }),
      onObservacao: (v: string) => atualizar(chaves, (l) => ({ ...l, observacao: v || null })),
    };
  }

  async function importar() {
    setEtapa("gravando");
    const gravadas: string[] = [];
    for (const l of marcadas) {
      try {
        await criarSaidas({
          data: l.data,
          periodo: l.periodo,
          local: l.local?.trim() || null,
          publicador_id: l.publicador_id,
          observacao: l.observacao?.trim() || null,
          territorio_ids: l.territorio_ids,
        });
        gravadas.push(l.chave);
      } catch {
        setLinhas((atuais) => atuais.filter((x) => !gravadas.includes(x.chave)));
        toast.error(
          `${plural(gravadas.length)}; a de ${dataBR(l.data)} falhou. Tente de novo.`,
        );
        setEtapa("conferir");
        if (gravadas.length > 0) onImportado();
        return;
      }
    }
    toast.success(`${plural(gravadas.length)}.`);
    onImportado();
    setEtapa("escolher");
    setLinhas([]);
    setMesLido(null);
    onFechar();
  }

  return (
    <Sheet open={aberto} onOpenChange={(v) => !v && fechar()}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto sm:max-w-2xl"
        aria-describedby={undefined}
      >
        <SheetHeader className="border-b border-line">
          <SheetTitle className="text-jwblue-deep">
            Importar escala — {MES_NOME[mes.mes - 1]} de {mes.ano}
          </SheetTitle>
          <SheetDescription>
            {etapa === "conferir" || etapa === "gravando"
              ? `${linhas.length} saídas lidas. Confira antes de importar.`
              : "Envie uma foto ou o PDF da escala do mês."}
          </SheetDescription>
        </SheetHeader>

        {(etapa === "escolher" || etapa === "lendo") && (
          <div className="grid gap-3 p-4">
            <Input
              key={tentativa}
              type="file"
              accept="image/*,application/pdf"
              aria-label="Arquivo da escala"
              disabled={etapa === "lendo"}
              onChange={(e) => ler(e.target.files?.[0])}
            />
            {etapa === "lendo" && (
              <p className="text-[0.9rem] text-ink-soft" role="status">
                Lendo a escala…
              </p>
            )}
          </div>
        )}

        {(etapa === "conferir" || etapa === "gravando") && (
          <>
            <div className="grid gap-4 p-4">
              {mesDivergente && (
                <p className="rounded-lg border border-line bg-mist px-3 py-2 text-[0.85rem] text-ocre">
                  A tabela diz "{mesLido}", mas o Calendário está em{" "}
                  {MES_NOME[mes.mes - 1]} de {mes.ano}.
                </p>
              )}

              {avulsas.map((l) => {
                const rotulo = rotuloDa(l);
                return (
                  <section key={l.chave} className="grid gap-2 border-b border-line pb-4">
                    <label className="flex items-center gap-2 font-medium text-ink">
                      <Checkbox
                        aria-label={rotulo}
                        checked={l.marcada}
                        onCheckedChange={(v) =>
                          atualizar([l.chave], (x) => ({ ...x, marcada: v === true }))
                        }
                      />
                      <span aria-hidden="true">{rotulo}</span>
                    </label>
                    <Campos
                      rotulo={rotulo}
                      linha={l}
                      publicadores={publicadores}
                      {...camposPara([l])}
                    />
                    <Avisos avisos={l.avisos} />
                  </section>
                );
              })}

              {grupos.map((grupo) => {
                const titulo = tituloDoGrupo(grupo[0], grupo.length);
                const nome = nomeDoGrupo(titulo);
                return (
                  <section key={grupo[0].grupo} className="grid gap-2 border-b border-line pb-4">
                    <h3 className="font-medium text-ink">{titulo}</h3>
                    <Campos
                      rotulo={nome}
                      linha={grupo[0]}
                      publicadores={publicadores}
                      {...camposPara(grupo)}
                    />
                    <Avisos avisos={grupo[0].avisos.filter((a) => !ehAvisoDeData(a))} />
                    <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
                      {grupo.map((l) => {
                        const rotulo = rotuloDa(l);
                        return (
                          <li key={l.chave} className="grid gap-0.5">
                            <label className="flex items-center gap-2 text-[0.88rem] text-ink">
                              <Checkbox
                                aria-label={rotulo}
                                checked={l.marcada}
                                onCheckedChange={(v) =>
                                  atualizar([l.chave], (x) => ({ ...x, marcada: v === true }))
                                }
                              />
                              <span aria-hidden="true">{rotulo}</span>
                            </label>
                            <Avisos avisos={l.avisos.filter(ehAvisoDeData)} />
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>

            <div className="sticky bottom-0 flex justify-end gap-2 border-t border-line bg-white p-4">
              <Button variant="outline" onClick={fechar} disabled={ocupado}>
                Cancelar
              </Button>
              <Button onClick={importar} disabled={ocupado || marcadas.length === 0}>
                {etapa === "gravando" ? "Importando…" : `Importar ${marcadas.length}`}
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
