import {
  dataBR,
  diaDaSemana,
  diaDe,
  gradeDoMes,
  MES_NOME,
  mesmoMes,
  saidasDoDia,
  type Mes,
} from "./saidas";
import { hojeISO } from "./rodadas";
import type { Periodo, Publicador, Saida, Territorio } from "./types";

export interface SaidaEscala {
  periodo: Periodo;
  local: string | null;
  dirigente: string;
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
  local: number;
  dirigente: number;
  territorio: number;
  observacao: number;
  letrasDoLocal: number;
  letrasDoDirigente: number;
  letrasDaObservacao: number;
}

interface Cabecalho {
  titulo: string;
  geradoEm: string;
  aviso: string;
  tipografia: Tipografia;
}

export interface EscalaSemana extends Cabecalho {
  semanas: DiaEscala[][];
}

export interface DomingoEscala {
  data: string;
  dia: number;
  saidas: (SaidaEscala | null)[];
}

export interface EscalaDomingos extends Cabecalho {
  colunas: number;
  domingos: DomingoEscala[];
}

export const TIPO_SEMANA: Tipografia = {
  local: 17,
  dirigente: 15,
  territorio: 15,
  observacao: 13,
  letrasDoLocal: 40,
  letrasDoDirigente: 30,
  letrasDaObservacao: 40,
};

export const TIPO_DOMINGOS: Tipografia = {
  ...TIPO_SEMANA,
  local: 24,
  dirigente: 20,
  territorio: 20,
  observacao: 17,
};

const COLUNAS_MEDIDAS = 4;

function tipoDosDomingos(colunas: number): Tipografia {
  if (colunas <= COLUNAS_MEDIDAS) return TIPO_DOMINGOS;
  const reduzir = (tamanho: number) =>
    Math.floor((tamanho * COLUNAS_MEDIDAS * 2) / colunas) / 2;
  return {
    ...TIPO_DOMINGOS,
    local: reduzir(TIPO_DOMINGOS.local),
    dirigente: reduzir(TIPO_DOMINGOS.dirigente),
    territorio: reduzir(TIPO_DOMINGOS.territorio),
    observacao: reduzir(TIPO_DOMINGOS.observacao),
  };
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
    dirigente: cortar(
      (s.publicador_id && nomeDe.get(s.publicador_id)) || "a definir",
      tipo.letrasDoDirigente,
    ),
    territorios: s.territorio_ids.flatMap((id) => {
      const numero = numeroDe.get(id);
      return numero ? [numero] : [];
    }),
    observacao: s.observacao && cortar(s.observacao, tipo.letrasDaObservacao),
  });
}

function cabecalho(m: Mes, aviso: string, hoje: string, tipografia: Tipografia): Cabecalho {
  return {
    titulo: `${MES_NOME[m.mes - 1]} ${m.ano}`,
    geradoEm: dataBR(hoje),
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
  hoje: string = hojeISO(),
): EscalaSemana {
  const converter = paraEscala(territorios, publicadores, TIPO_SEMANA);
  const grade = gradeDoMes(m);
  const semanas: DiaEscala[][] = [];
  for (let i = 0; i < grade.length; i += 7) {
    const dias = grade.slice(i + 1, i + 7).map((data): DiaEscala => {
      const doMes = mesmoMes(data, m);
      return {
        data,
        dia: diaDe(data),
        doMes,
        diaDaSemana: diaDaSemana(data),
        saidas: doMes ? saidasDoDia(saidas, data).map(converter) : [],
      };
    });
    if (dias.some((d) => d.doMes)) semanas.push(dias);
  }
  return { ...cabecalho(m, aviso, hoje, TIPO_SEMANA), semanas };
}

export function escalaDosDomingos(
  m: Mes,
  saidas: Saida[],
  territorios: Territorio[],
  publicadores: Publicador[],
  aviso: string,
  hoje: string = hojeISO(),
): EscalaDomingos {
  const converter = paraEscala(territorios, publicadores, TIPO_DOMINGOS);
  const doDia = gradeDoMes(m)
    .filter((data) => diaDaSemana(data) === 0 && mesmoMes(data, m))
    .map((data) => ({ data, saidas: saidasDoDia(saidas, data).map(converter) }));
  const colunas = Math.max(1, ...doDia.map((d) => d.saidas.length));
  return {
    ...cabecalho(m, aviso, hoje, tipoDosDomingos(colunas)),
    colunas,
    domingos: doDia.map(({ data, saidas: doDomingo }) => ({
      data,
      dia: diaDe(data),
      saidas: Array.from({ length: colunas }, (_, i) => doDomingo[i] ?? null),
    })),
  };
}
