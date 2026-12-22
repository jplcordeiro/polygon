import { supabase, todasAsLinhas } from "./supabase";
import { quadrasDe } from "./territorios";
import type { EmRodada } from "./rodadas";
import type { Publicador } from "./types";

export interface Marca {
  saida_id: string;
  territorio_id: string;
  quadra_id: string;
  data: string;
  local: string | null;
  publicador_id: string | null;
}

export interface PassagemQuadra {
  data: string;
  local: string | null;
  dirigente: string | null;
}

export interface Parada {
  id: string;
  observacao: string | null;
  created_at: string;
  territorio_id: string;
  quadra_id: string;
  saida_id: string;
  lng: number;
  lat: number;
  data: string;
  local: string | null;
  publicador_id: string | null;
}

export interface Progresso {
  feitas: number;
  total: number;
  emAndamento: number;
  concluido: boolean;
}

export function marcasDaRodada(t: EmRodada, marcas: Marca[]): Marca[] {
  return marcas.filter(
    (m) => m.territorio_id === t.id && (!t.inicio || m.data >= t.inicio),
  );
}

export function quadrasFeitasDe(t: EmRodada, marcas: Marca[]): Set<string> {
  const existentes = new Set(quadrasDe(t.limites).map((q) => q.id));
  return new Set(
    marcasDaRodada(t, marcas)
      .map((m) => m.quadra_id)
      .filter((id) => existentes.has(id)),
  );
}

export function paradasDaRodada(t: EmRodada, paradas: Parada[]): Parada[] {
  return paradas.filter(
    (p) => p.territorio_id === t.id && (!t.inicio || p.data >= t.inicio),
  );
}

export function paradaAtualDe(
  t: EmRodada,
  marcas: Marca[],
  paradas: Parada[],
): Map<string, Parada[]> {
  const existentes = new Set(quadrasDe(t.limites).map((q) => q.id));
  const feitas = quadrasFeitasDe(t, marcas);
  const atual = new Map<string, Parada[]>();
  const ordenadas = [...paradasDaRodada(t, paradas)].sort((a, b) =>
    a.created_at.localeCompare(b.created_at),
  );
  for (const p of ordenadas) {
    if (!existentes.has(p.quadra_id) || feitas.has(p.quadra_id)) continue;
    const daQuadra = atual.get(p.quadra_id) ?? [];
    if (daQuadra.length > 0 && daQuadra[0].data > p.data) continue;
    const mantidas = daQuadra.filter((q) => q.data === p.data);
    atual.set(p.quadra_id, [...mantidas, p]);
  }
  return atual;
}

export function bloqueioDeParada(
  t: EmRodada,
  marcas: Marca[],
  paradas: Parada[],
  quadraId: string,
  saida: { id: string; data: string },
): Parada | null {
  return (
    paradaAtualDe(t, marcas, paradas)
      .get(quadraId)
      ?.find((p) => p.data > saida.data) ?? null
  );
}

export function substituidasPor(
  paradas: Parada[],
  territorio_id: string,
  quadra_id: string,
  data: string,
): string[] {
  return paradas
    .filter(
      (p) =>
        p.territorio_id === territorio_id &&
        p.quadra_id === quadra_id &&
        p.data < data,
    )
    .map((p) => p.id);
}

export function historicoDaQuadra(
  territorio_id: string,
  quadra_id: string,
  marcas: Marca[],
  publicadores: Publicador[],
): PassagemQuadra[] {
  const nome = (id: string | null) =>
    id ? (publicadores.find((p) => p.id === id)?.nome ?? null) : null;
  return marcas
    .filter((m) => m.territorio_id === territorio_id && m.quadra_id === quadra_id)
    .map((m) => ({ data: m.data, local: m.local, dirigente: nome(m.publicador_id) }))
    .sort((a, b) => b.data.localeCompare(a.data));
}

export function progressoDe(
  t: EmRodada,
  marcas: Marca[],
  paradas: Parada[] = [],
): Progresso {
  const total = quadrasDe(t.limites).length;
  const feitas = quadrasFeitasDe(t, marcas).size;
  const emAndamento = paradaAtualDe(t, marcas, paradas).size;
  return { feitas, total, emAndamento, concluido: total > 0 && feitas === total };
}

type MarcaRow = Omit<Marca, "data" | "local" | "publicador_id">;
type SaidaRow = { id: string; data: string; local: string | null; publicador_id: string | null };
type ParadaRow = Omit<Parada, "data" | "local" | "publicador_id">;

export async function listMarcas(): Promise<Marca[]> {
  const [marcadas, saidas] = await Promise.all([
    todasAsLinhas<MarcaRow>((de, ate) =>
      supabase
        .from("quadra_feita")
        .select("saida_id, territorio_id, quadra_id")
        .order("saida_id")
        .order("quadra_id")
        .range(de, ate),
    ),
    supabase.from("saida").select("id, data, local, publicador_id"),
  ]);
  if (saidas.error) throw saidas.error;

  const saidaDe = new Map((saidas.data as SaidaRow[]).map((s) => [s.id, s]));
  return marcadas.flatMap((m) => {
    const s = saidaDe.get(m.saida_id);
    return s
      ? [{ ...m, data: s.data, local: s.local, publicador_id: s.publicador_id }]
      : [];
  });
}

export async function listParadas(): Promise<Parada[]> {
  const [paradas, saidas] = await Promise.all([
    todasAsLinhas<ParadaRow>((de, ate) =>
      supabase
        .from("ponto_parada")
        .select("id, territorio_id, quadra_id, saida_id, lng, lat, observacao, created_at")
        .order("saida_id")
        .order("quadra_id")
        .range(de, ate),
    ),
    supabase.from("saida").select("id, data, local, publicador_id"),
  ]);
  if (saidas.error) throw saidas.error;

  const saidaDe = new Map((saidas.data as SaidaRow[]).map((s) => [s.id, s]));
  return paradas.flatMap((p) => {
    const s = saidaDe.get(p.saida_id);
    return s
      ? [{ ...p, data: s.data, local: s.local, publicador_id: s.publicador_id }]
      : [];
  });
}

export async function pararEm(
  saida_id: string,
  territorio_id: string,
  quadra_id: string,
  lng: number,
  lat: number,
  observacao: string | null,
  substituir: string[],
): Promise<ParadaRow> {
  if (substituir.length > 0) {
    const { error } = await supabase.from("ponto_parada").delete().in("id", substituir);
    if (error) throw error;
  }
  const { data, error } = await supabase
    .from("ponto_parada")
    .insert({ saida_id, territorio_id, quadra_id, lng, lat, observacao })
    .select()
    .single();
  if (error) throw error;
  return data as ParadaRow;
}

export async function limparParada(id: string): Promise<void> {
  const { error } = await supabase.from("ponto_parada").delete().eq("id", id);
  if (error) throw error;
}

export async function limparParadasDaQuadra(
  territorio_id: string,
  quadra_id: string,
): Promise<void> {
  const { error } = await supabase
    .from("ponto_parada")
    .delete()
    .eq("territorio_id", territorio_id)
    .eq("quadra_id", quadra_id);
  if (error) throw error;
}

export async function marcarQuadra(
  saida_id: string,
  territorio_id: string,
  quadra_id: string,
): Promise<void> {
  const { error } = await supabase
    .from("quadra_feita")
    .insert({ saida_id, territorio_id, quadra_id });
  if (error) throw error;
}

export async function desmarcarQuadra(
  saida_id: string,
  territorio_id: string,
  quadra_id: string,
): Promise<void> {
  const { error } = await supabase
    .from("quadra_feita")
    .delete()
    .eq("saida_id", saida_id)
    .eq("territorio_id", territorio_id)
    .eq("quadra_id", quadra_id);
  if (error) throw error;
}

