import type { Cardio, TipoCardio } from './db';
import { inicioDaSemana } from './progresso';

// Vocabulário: ver GLOSSARY.md (Atividade de cardio, Ritmo).

/** Como se mostra o ritmo: tempo por distância (corrida, remo, natação) ou velocidade (bicicleta). */
export type UnidadeRitmo = 'min/km' | 'min/500m' | 'min/100m' | 'km/h';

export interface Modalidade {
  id: TipoCardio;
  nome: string;
  /** Unidade em que se escreve a distância; null = sem distância (ex.: corda). */
  distancia: 'km' | 'm' | null;
  ritmo: UnidadeRitmo | null;
}

export const MODALIDADES: Modalidade[] = [
  { id: 'corrida', nome: 'Corrida', distancia: 'km', ritmo: 'min/km' },
  { id: 'caminhada', nome: 'Caminhada', distancia: 'km', ritmo: 'min/km' },
  { id: 'bicicleta', nome: 'Bicicleta', distancia: 'km', ritmo: 'km/h' },
  { id: 'remo', nome: 'Remo', distancia: 'm', ritmo: 'min/500m' },
  { id: 'natacao', nome: 'Natação', distancia: 'm', ritmo: 'min/100m' },
  { id: 'eliptica', nome: 'Elíptica', distancia: 'km', ritmo: 'km/h' },
  { id: 'skierg', nome: 'SkiErg', distancia: 'm', ritmo: 'min/500m' },
  { id: 'escadas', nome: 'Escadas', distancia: null, ritmo: null },
  { id: 'corda', nome: 'Corda', distancia: null, ritmo: null },
  { id: 'outro', nome: 'Outro', distancia: 'km', ritmo: 'km/h' },
];

export const modalidade = (t: TipoCardio): Modalidade => MODALIDADES.find((m) => m.id === t) ?? MODALIDADES[MODALIDADES.length - 1];

const POR: Record<Exclude<UnidadeRitmo, 'km/h'>, number> = { 'min/km': 1000, 'min/500m': 500, 'min/100m': 100 };

export interface Ritmo {
  /** Segundos por unidade de distância, ou km/h. */
  valor: number;
  unidade: UnidadeRitmo;
  /** Para o ritmo em tempo por distância, mais baixo é mais rápido. */
  menorMelhor: boolean;
  texto: string;
}

/** Ritmo calculado a partir da duração e da distância; null sem distância ou sem duração. */
export function ritmo(c: Pick<Cardio, 'tipo' | 'duracaoSeg' | 'distanciaM'>): Ritmo | null {
  const unidade = modalidade(c.tipo).ritmo;
  if (!unidade || !c.distanciaM || c.distanciaM <= 0 || !(c.duracaoSeg > 0)) return null;
  const valor = unidade === 'km/h' ? c.distanciaM / 1000 / (c.duracaoSeg / 3600) : c.duracaoSeg / (c.distanciaM / POR[unidade]);
  return { valor, unidade, menorMelhor: unidade !== 'km/h', texto: fmtRitmo(valor, unidade) };
}

const virgula = (n: number, casas: number) => String(Math.round(n * 10 ** casas) / 10 ** casas).replace('.', ',');

/** "5:20 /km", "1:52 /500 m", "2:05 /100 m" ou "24,5 km/h". */
export function fmtRitmo(valor: number, unidade: UnidadeRitmo): string {
  if (unidade === 'km/h') return `${virgula(valor, 1)} km/h`;
  const sufixo = unidade === 'min/km' ? '/km' : unidade === 'min/500m' ? '/500 m' : '/100 m';
  return `${fmtDuracao(valor)} ${sufixo}`;
}

/** "45:00" ou "1:05:30". */
export function fmtDuracao(seg: number): string {
  const s = Math.max(0, Math.round(seg));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** Duração legível para totais: "45 min" ou "3 h 05 min". */
export function fmtHoras(seg: number): string {
  const min = Math.round(seg / 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}

/** Distância na unidade da modalidade: "5,25 km" ou "1500 m". Sem modalidade, em km. */
export function fmtDistancia(m: number, tipo?: TipoCardio): string {
  if (tipo && modalidade(tipo).distancia === 'm') return `${Math.round(m)} m`;
  return `${virgula(m / 1000, 2)} km`;
}

/** Lê a distância escrita na unidade da modalidade e devolve metros; '' → undefined; inválida → null. */
export function lerDistancia(texto: string, tipo: TipoCardio): number | undefined | null {
  const t = texto.trim().replace(',', '.');
  if (!t) return undefined;
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return modalidade(tipo).distancia === 'm' ? Math.round(n) : Math.round(n * 1000);
}

/** Distância em texto para o campo do formulário, na unidade da modalidade. */
export function distanciaParaCampo(m: number | undefined, tipo: TipoCardio): string {
  if (m == null) return '';
  return modalidade(tipo).distancia === 'm' ? String(Math.round(m)) : virgula(m / 1000, 3);
}

/** Problemas que impedem guardar a atividade, por ordem; vazio = pode guardar. */
export function problemas(c: Partial<Cardio>): string[] {
  const p: string[] = [];
  if (!(c.duracaoSeg && c.duracaoSeg > 0)) p.push('Indica a duração.');
  if (c.duracaoSeg && c.duracaoSeg > 24 * 3600) p.push('A duração não pode passar de 24 horas.');
  if (c.distanciaM != null && c.distanciaM <= 0) p.push('A distância tem de ser maior do que zero.');
  if (c.fcMedia != null && (c.fcMedia < 30 || c.fcMedia > 250)) p.push('A FC média deve estar entre 30 e 250 bpm.');
  return p;
}

export interface Semana {
  /** Segunda-feira às 00:00, em ms. */
  inicio: number;
  distanciaM: number;
  duracaoSeg: number;
  atividades: number;
}

/** Totais das últimas `n` semanas (segunda a domingo), da mais antiga para a atual, incluindo semanas vazias. */
export function totaisSemanais(lista: Cardio[], n = 12, agora = new Date(), tipo?: TipoCardio): Semana[] {
  const atual = inicioDaSemana(agora);
  const semanas: Semana[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(atual);
    d.setDate(d.getDate() - 7 * i);
    semanas.push({ inicio: d.getTime(), distanciaM: 0, duracaoSeg: 0, atividades: 0 });
  }
  const fim = new Date(atual);
  fim.setDate(fim.getDate() + 7);
  for (const c of lista) {
    if (tipo && c.tipo !== tipo) continue;
    if (c.data < semanas[0].inicio || c.data >= fim.getTime()) continue;
    let k = semanas.length - 1;
    while (k > 0 && c.data < semanas[k].inicio) k--;
    semanas[k].distanciaM += c.distanciaM ?? 0;
    semanas[k].duracaoSeg += c.duracaoSeg;
    semanas[k].atividades += 1;
  }
  return semanas;
}

/** Ritmo de cada atividade de uma modalidade, da mais antiga para a mais recente. */
export function historicoRitmo(lista: Cardio[], tipo: TipoCardio): { data: number; valor: number }[] {
  return lista
    .filter((c) => c.tipo === tipo)
    .map((c) => ({ data: c.data, r: ritmo(c) }))
    .filter((p): p is { data: number; r: Ritmo } => p.r != null)
    .sort((a, b) => a.data - b.data)
    .map((p) => ({ data: p.data, valor: p.r.valor }));
}

export interface RecordesCardio {
  maiorDistancia?: Cardio;
  maisLonga?: Cardio;
  melhorRitmo?: Cardio;
}

/** Melhores marcas de uma modalidade: maior distância, atividade mais longa e melhor ritmo. */
export function recordesCardio(lista: Cardio[], tipo: TipoCardio): RecordesCardio {
  const r: RecordesCardio = {};
  for (const c of lista.filter((x) => x.tipo === tipo)) {
    if (c.distanciaM && (!r.maiorDistancia || c.distanciaM > (r.maiorDistancia.distanciaM ?? 0))) r.maiorDistancia = c;
    if (!r.maisLonga || c.duracaoSeg > r.maisLonga.duracaoSeg) r.maisLonga = c;
    const rc = ritmo(c);
    if (rc) {
      const rm = r.melhorRitmo && ritmo(r.melhorRitmo);
      if (!rm || (rc.menorMelhor ? rc.valor < rm.valor : rc.valor > rm.valor)) r.melhorRitmo = c;
    }
  }
  return r;
}

/** "2026-12-06T08:30" no fuso local, para um campo datetime-local. */
export function paraDataLocal(t: number): string {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function deDataLocal(s: string): number | null {
  const t = new Date(s).getTime();
  return Number.isNaN(t) ? null : t;
}

/** Duração partida em horas, minutos e segundos para o formulário. */
export const partesDuracao = (seg: number) => ({ h: Math.floor(seg / 3600), min: Math.floor((seg % 3600) / 60), s: Math.round(seg % 60) });
