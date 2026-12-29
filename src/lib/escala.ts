import {
  datasDosGrupos,
  diaDaSemana,
  diaDe,
  diaDosGrupos,
  MES_NOME,
  mesmoMes,
  saidasDoDia,
  semanasSemGrupos,
  type DiaDosGrupos,
  type Mes,
} from "./saidas";
import type { Periodo, Publicador, Saida, Territorio } from "./types";

export interface SaidaEscala {
  periodo: Periodo;
  local: string | null;
  dirigente: string | null;
  territorios: string[];
  observacao: string | null;
}

export interface DiaEscala {
  data: string;
  dia: number;
  doMes: boolean;
  diaDaSemana: number;
  saidas: SaidaEscala[];
}

export interface Tipografia {
  dia: number;
  periodo: number;
  aviso: number;
  local: number;
  dirigente: number;
  territorio: number;
  observacao: number;
  letrasDoLocal: number;
  letrasDoDirigente: number;
}

interface Cabecalho {
  titulo: string;
  aviso: string;
  tipografia: Tipografia;
}

export interface EscalaSemana extends Cabecalho {
  semanas: DiaEscala[][];
}

export interface DiaDeGrupos {
  data: string;
  dia: number;
  saidas: (SaidaEscala | null)[];
}

export interface EscalaGrupos extends Cabecalho {
  diaDosGrupos: DiaDosGrupos;
  colunas: number;
  dias: DiaDeGrupos[];
}

export const TIPO_SEMANA: Tipografia = {
  dia: 28,
  periodo: 15,
  aviso: 20,
  local: 22,
  dirigente: 18,
  territorio: 17,
  observacao: 16,
  letrasDoLocal: 40,
  letrasDoDirigente: 30,
};

export const TIPO_GRUPOS: Tipografia = {
  ...TIPO_SEMANA,
  dia: 22,
  periodo: 10,
  aviso: 13,
  local: 24,
  dirigente: 18,
  territorio: 16,
  observacao: 16,
};

const COLUNAS_MEDIDAS = 4;

function tipoDosGrupos(colunas: number): Tipografia {
  if (colunas <= COLUNAS_MEDIDAS) return TIPO_GRUPOS;
  const reduzir = (tamanho: number) =>
    Math.floor((tamanho * COLUNAS_MEDIDAS * 2) / colunas) / 2;
  return {
    ...TIPO_GRUPOS,
    dia: reduzir(TIPO_GRUPOS.dia),
    local: reduzir(TIPO_GRUPOS.local),
    dirigente: reduzir(TIPO_GRUPOS.dirigente),
    territorio: reduzir(TIPO_GRUPOS.territorio),
    observacao: reduzir(TIPO_GRUPOS.observacao),
  };
}

function dirigenteDe(
  id: string | null,
  nomeDe: Map<string, string>,
  letras: number,
): string | null {
  const nome = id && nomeDe.get(id);
  return nome ? cortar(nome, letras) : null;
}

function cortar(texto: string, letras: number): string {
  return texto.length <= letras ? texto : `${texto.slice(0, letras - 1).trimEnd()}…`;
}

function paraEscala(
  territorios: Territorio[],
  publicadores: Publicador[],
  tipo: Tipografia,
): (s: Saida) => SaidaEscala {
  const numeroDe = new Map(territorios.map((t) => [t.id, t.numero]));
  const nomeDe = new Map(publicadores.map((p) => [p.id, p.nome]));
  return (s) => ({
    periodo: s.periodo,
    local: s.local && cortar(s.local, tipo.letrasDoLocal),
    dirigente: dirigenteDe(s.publicador_id, nomeDe, tipo.letrasDoDirigente),
    territorios: s.territorio_ids.flatMap((id) => {
      const numero = numeroDe.get(id);
      return numero ? [numero] : [];
    }),
    observacao: s.observacao,
  });
}

function cabecalho(m: Mes, aviso: string, tipografia: Tipografia): Cabecalho {
  return {
    titulo: `${MES_NOME[m.mes - 1]} ${m.ano}`,
    aviso: aviso.trim(),
    tipografia,
  };
}

export function escalaDaSemana(
  m: Mes,
  saidas: Saida[],
  territorios: Territorio[],
  publicadores: Publicador[],
  aviso: string,
): EscalaSemana {
  const converter = paraEscala(territorios, publicadores, TIPO_SEMANA);
  const semanas = semanasSemGrupos(m).map((datas) =>
    datas.map((data): DiaEscala => {
      const doMes = mesmoMes(data, m);
      return {
        data,
        dia: diaDe(data),
        doMes,
        diaDaSemana: diaDaSemana(data),
        saidas: doMes ? saidasDoDia(saidas, data).map(converter) : [],
      };
    }),
  );
  return { ...cabecalho(m, aviso, TIPO_SEMANA), semanas };
}

export function escalaDosGrupos(
  m: Mes,
  saidas: Saida[],
  territorios: Territorio[],
  publicadores: Publicador[],
  aviso: string,
): EscalaGrupos {
  const converter = paraEscala(territorios, publicadores, TIPO_GRUPOS);
  const doDia = datasDosGrupos(m).map((data) => ({
    data,
    saidas: saidasDoDia(saidas, data).map(converter),
  }));
  const colunas = Math.max(1, ...doDia.map((d) => d.saidas.length));
  return {
    ...cabecalho(m, aviso, tipoDosGrupos(colunas)),
    diaDosGrupos: diaDosGrupos(m),
    colunas,
    dias: doDia.map(({ data, saidas: grupos }) => ({
      data,
      dia: diaDe(data),
      saidas: Array.from({ length: colunas }, (_, i) => grupos[i] ?? null),
    })),
  };
}
