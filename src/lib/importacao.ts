import { iso, mesmoMes, type Mes } from "./saidas";
import type { Periodo, Publicador, Saida, Territorio } from "./types";

export type Quando = { tipo: "dia"; dia: number } | { tipo: "semanal"; diaSemana: number };

export interface LinhaLida {
  quando: Quando;
  local: string | null;
  dirigente: string | null;
  territorios: string[];
  grupo: string | null;
  cartas: boolean;
}

export interface LeituraEscala {
  mesLido: string | null;
  linhas: LinhaLida[];
}

export interface Aviso {
  tipo:
    | "dirigente-aproximado"
    | "dirigente-nao-encontrado"
    | "territorio-nao-encontrado"
    | "ja-existe"
    | "data-invalida";
  texto: string;
}

export interface LinhaConferencia {
  chave: string;
  grupo: string | null;
  data: string;
  periodo: Periodo;
  local: string | null;
  publicador_id: string | null;
  observacao: string | null;
  territorio_ids: string[];
  marcada: boolean;
  avisos: Aviso[];
  lido: { dirigente: string | null; territorios: string[] };
}

export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function palavras(texto: string): string[] {
  return normalizar(texto.replace(/\./g, " "))
    .split(" ")
    .filter((p) => p);
}

function abrevia(lidas: string[], nome: string[]): boolean {
  let i = 0;
  for (const palavra of nome) {
    if (i < lidas.length && palavra.startsWith(lidas[i])) i++;
  }
  return i === lidas.length;
}

export function associarDirigente(
  lido: string | null,
  publicadores: Publicador[],
): { publicador_id: string | null; aviso: Aviso | null } {
  if (!lido || !lido.trim()) return { publicador_id: null, aviso: null };

  const alvo = normalizar(lido);
  const exato = publicadores.find((p) => normalizar(p.nome) === alvo);
  if (exato) return { publicador_id: exato.id, aviso: null };

  const lidas = palavras(lido);
  const candidatos = publicadores.filter((p) => abrevia(lidas, palavras(p.nome)));
  if (candidatos.length === 1) {
    return {
      publicador_id: candidatos[0].id,
      aviso: {
        tipo: "dirigente-aproximado",
        texto: `lido: "${lido.trim()}"`,
      },
    };
  }
  return {
    publicador_id: null,
    aviso: { tipo: "dirigente-nao-encontrado", texto: `lido: "${lido.trim()}"` },
  };
}

const semZeros = (numero: string) => numero.trim().replace(/^0+(?=\d)/, "");

export function associarTerritorios(
  lidos: string[],
  territorios: Territorio[],
): { territorio_ids: string[]; avisos: Aviso[] } {
  const territorio_ids: string[] = [];
  const avisos: Aviso[] = [];
  for (const lido of lidos) {
    if (!lido.trim()) continue;
    const t = territorios.find((x) => semZeros(x.numero) === semZeros(lido));
    if (t) {
      if (!territorio_ids.includes(t.id)) territorio_ids.push(t.id);
    } else {
      avisos.push({
        tipo: "territorio-nao-encontrado",
        texto: `território ${lido.trim()} não cadastrado`,
      });
    }
  }
  return { territorio_ids, avisos };
}

function observacaoDe(linha: LinhaLida): string | null {
  return [linha.cartas ? "Cartas 18:30" : null, linha.grupo?.trim() || null]
    .filter(Boolean)
    .join(" · ") || null;
}

function datasDe(quando: Quando, mes: Mes): string[] {
  if (quando.tipo === "dia") return [iso(mes, quando.dia)];
  const primeiro = new Date(mes.ano, mes.mes - 1, 1).getDay();
  const ultimo = new Date(mes.ano, mes.mes, 0).getDate();
  const datas: string[] = [];
  for (let dia = 1 + ((quando.diaSemana - primeiro + 7) % 7); dia <= ultimo; dia += 7) {
    datas.push(iso(mes, dia));
  }
  return datas;
}

const ORDEM: Record<Periodo, number> = { manha: 0, tarde: 1 };

const chaveDeSaida = (data: string, periodo: Periodo, local: string | null) =>
  `${data}|${periodo}|${normalizar(local ?? "")}`;

export function associarLinhas(
  leitura: LeituraEscala,
  mes: Mes,
  publicadores: Publicador[],
  territorios: Territorio[],
  existentes: Saida[],
): LinhaConferencia[] {
  const vistas = new Set(existentes.map((s) => chaveDeSaida(s.data, s.periodo, s.local)));
  const linhas: LinhaConferencia[] = [];

  leitura.linhas.forEach((lida, indice) => {
    const periodo: Periodo = lida.quando.tipo === "dia" ? "manha" : "tarde";
    const grupo = lida.quando.tipo === "semanal" ? `semanal-${indice}` : null;
    const local = lida.local?.trim() || null;
    const dirigente = associarDirigente(lida.dirigente, publicadores);
    const terr = associarTerritorios(lida.territorios, territorios);

    for (const data of datasDe(lida.quando, mes)) {
      const avisos: Aviso[] = [];
      if (dirigente.aviso) avisos.push(dirigente.aviso);
      avisos.push(...terr.avisos);

      let marcada = true;
      if (!mesmoMes(data, mes)) {
        marcada = false;
        avisos.push({ tipo: "data-invalida", texto: "dia não existe neste mês" });
      } else {
        const chave = chaveDeSaida(data, periodo, local);
        if (vistas.has(chave)) {
          marcada = false;
          avisos.push({ tipo: "ja-existe", texto: "já existe" });
        }
        vistas.add(chave);
      }

      linhas.push({
        chave: `${indice}-${data}`,
        grupo,
        data,
        periodo,
        local,
        publicador_id: dirigente.publicador_id,
        observacao: observacaoDe(lida),
        territorio_ids: terr.territorio_ids,
        marcada,
        avisos,
        lido: { dirigente: lida.dirigente, territorios: lida.territorios },
      });
    }
  });

  return linhas.sort(
    (a, b) => a.data.localeCompare(b.data) || ORDEM[a.periodo] - ORDEM[b.periodo],
  );
}
