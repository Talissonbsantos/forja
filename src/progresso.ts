import type { Exercicio, Serie, SerieAlvo, Sessao } from './db';
import { fmtKg, fmtRpe, seriesEfetivas } from './logica';

// Passo 2: 1RM estimada, recordes, volume semanal e sugestão de progressão de carga.
// A progressão segue os princípios de Eric Helms ("The Muscle and Strength Pyramid"):
// autorregulação por RPE, dupla progressão dentro da gama de repetições e Deload perante estagnação.

/** 1RM estimada (Epley). Só para Séries com 1 a 10 repetições; acima disso a estimativa deixa de ser fiável. */
export function e1rm(kg: number, reps: number): number | null {
  if (reps < 1 || reps > 10 || kg <= 0) return null;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

/** Carga para fazer `reps` repetições a um dado RPE, a partir de uma 1RM estimada (Epley com repetições em reserva). */
export function cargaPara(umRm: number, reps: number, rpe: number): number {
  const total = reps + Math.max(0, 10 - rpe);
  return total <= 1 ? umRm : umRm / (1 + total / 30);
}

/** 1RM estimada de uma Série tendo em conta o RPE (repetições em reserva somadas às feitas). */
function e1rmComRpe(s: Serie): number | null {
  const rir = s.rpe != null ? Math.max(0, 10 - s.rpe) : 0;
  if (s.reps + rir > 10) return null;
  return s.reps + rir === 1 ? s.kg : s.kg * (1 + (s.reps + rir) / 30);
}

export interface PontoExercicio {
  sessaoId: string;
  data: number;
  /** Melhor 1RM estimada da Sessão (Séries efetivas até 10 reps). */
  e1rm: number | null;
  cargaMax: number;
  /** Volume do Exercício na Sessão (kg × reps, Séries efetivas). */
  volume: number;
  series: number;
}

/** Evolução de um Exercício, uma entrada por Sessão terminada, da mais antiga para a mais recente. */
export function historicoExercicio(sessoes: Sessao[], exercicioId: string): PontoExercicio[] {
  return sessoes
    .filter((s) => s.fim)
    .sort((a, b) => a.inicio - b.inicio)
    .flatMap((s) => {
      const series = s.exercicios.filter((e) => e.exercicioId === exercicioId).flatMap((e) => seriesEfetivas(e.series));
      if (!series.length) return [];
      const rms = series.map((x) => e1rm(x.kg, x.reps)).filter((v): v is number => v != null);
      return [{
        sessaoId: s.id,
        data: s.inicio,
        e1rm: rms.length ? Math.max(...rms) : null,
        cargaMax: Math.max(...series.map((x) => x.kg)),
        volume: series.reduce((t, x) => t + x.kg * x.reps, 0),
        series: series.length,
      }];
    });
}

export type TipoRecorde = 'carga' | 'e1rm' | 'volume';
export const NOMES_RECORDE: Record<TipoRecorde, string> = { carga: 'Carga máxima', e1rm: '1RM estimada', volume: 'Volume' };

export interface Recorde {
  exercicioId: string;
  tipo: TipoRecorde;
  valor: number;
  data: number;
  sessaoId: string;
  /** Valor anterior que foi batido, se havia. */
  anterior?: number;
}

const valorDe = (p: PontoExercicio, t: TipoRecorde) => (t === 'carga' ? p.cargaMax : t === 'e1rm' ? p.e1rm : p.volume);

/** Recordes atuais de um Exercício. */
export function recordesAtuais(pontos: PontoExercicio[], exercicioId: string): Recorde[] {
  return (['carga', 'e1rm', 'volume'] as TipoRecorde[]).flatMap((tipo) => {
    let melhor: PontoExercicio | null = null;
    for (const p of pontos) {
      const v = valorDe(p, tipo);
      if (v != null && (melhor == null || v > (valorDe(melhor, tipo) ?? 0))) melhor = p;
    }
    return melhor ? [{ exercicioId, tipo, valor: valorDe(melhor, tipo)!, data: melhor.data, sessaoId: melhor.sessaoId }] : [];
  });
}

/** Recordes batidos numa Sessão, comparando com todas as Sessões terminadas antes dela. A primeira vez não conta como recorde. */
export function recordesDaSessao(sessao: Sessao, todas: Sessao[]): Recorde[] {
  const anteriores = todas.filter((s) => s.fim && s.id !== sessao.id && s.inicio < sessao.inicio);
  const ids = [...new Set(sessao.exercicios.map((e) => e.exercicioId))];
  return ids.flatMap((id) => {
    const agora = historicoExercicio([{ ...sessao, fim: sessao.fim ?? Date.now() }], id)[0];
    const antes = historicoExercicio(anteriores, id);
    if (!agora || !antes.length) return [];
    return (['carga', 'e1rm', 'volume'] as TipoRecorde[]).flatMap((tipo) => {
      const v = valorDe(agora, tipo);
      const vs = antes.map((p) => valorDe(p, tipo)).filter((x): x is number => x != null);
      const max = vs.length ? Math.max(...vs) : undefined;
      if (v == null || max == null || v <= max + 1e-9) return [];
      return [{ exercicioId: id, tipo, valor: v, data: sessao.inicio, sessaoId: sessao.id, anterior: max }];
    });
  });
}

/** Arredonda para mostrar: 1RM estimada ao meio quilo, volume ao quilo. */
export const fmtRecorde = (r: { tipo: TipoRecorde; valor: number }) => {
  const v = r.tipo === 'e1rm' ? Math.round(r.valor * 2) / 2 : r.tipo === 'volume' ? Math.round(r.valor) : r.valor;
  return `${fmtKg(v)} kg`;
};

/** Segunda-feira 00:00 da semana de `d`. */
export function inicioDaSemana(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/** Séries efetivas por grupo muscular na semana que começa em `inicio`. */
export function seriesPorMusculo(sessoes: Sessao[], exercicios: Exercicio[], inicio: Date): { musculo: string; series: number }[] {
  const de = inicio.getTime();
  const ate = de + 7 * 86400_000;
  const conta = new Map<string, number>();
  for (const s of sessoes) {
    if (!s.fim || s.inicio < de || s.inicio >= ate) continue;
    for (const e of s.exercicios) {
      const m = exercicios.find((x) => x.id === e.exercicioId)?.musculo ?? 'Outro';
      conta.set(m, (conta.get(m) ?? 0) + seriesEfetivas(e.series).length);
    }
  }
  return [...conta].filter(([, n]) => n > 0).map(([musculo, series]) => ({ musculo, series })).sort((a, b) => b.series - a.series);
}

/** Gama de Séries efetivas semanais por músculo recomendada para hipertrofia (Helms: ~10 a 20). */
export const GAMA_SEMANAL = { min: 10, max: 20 };

/** Faixa semanal escolhida no Perfil, ou a padrão. */
export const gamaDe = (def?: { gamaSemanal?: { min: number; max: number } }) => def?.gamaSemanal ?? GAMA_SEMANAL;

// ---------- Sugestão de progressão ----------

export interface Sugestao {
  kg: number;
  reps: number;
  /** subir, manter, descer: direção da carga face à referência. */
  direcao: 'subir' | 'manter' | 'descer';
  motivo: string;
  /** Aviso de estagnação com proposta de Deload. */
  deload?: string;
}

const arredondar = (kg: number, salto: number) => Math.max(0, Math.round(Math.round(kg / salto) * salto * 100) / 100);
const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * Sugere carga e repetições para a próxima Série de um Exercício.
 *
 * - Antes da primeira Série: compara a última vez com o alvo da Rotina.
 *   Topo da gama de reps sem passar o RPE alvo → sobe a carga (dupla progressão).
 *   RPE real ≥ 1 ponto abaixo do alvo → sobe; ≥ 1 acima, ou reps abaixo da gama → desce.
 *   Caso contrário mantém a carga e tenta mais uma repetição.
 *   Com RPE registado, a nova carga vem da 1RM estimada (com repetições em reserva), arredondada ao salto do equipamento.
 * - Durante a Sessão: se a última Série ficou ≥ 1 ponto de RPE fora do alvo da próxima, ajusta a carga.
 * - Sem progresso na 1RM estimada nas últimas 3 vezes → propõe um Deload.
 */
export function sugerirProgressao(opcoes: {
  alvo?: SerieAlvo;
  feitasHoje: Serie[];
  ultimaVez: Serie[] | null;
  historico: PontoExercicio[];
  salto: number;
}): Sugestao | null {
  const { alvo, salto } = opcoes;
  if (!alvo || alvo.tipo === 'aquecimento') return null;
  const hoje = seriesEfetivas(opcoes.feitasHoje);

  // Durante a Sessão: autorregulação Série a Série.
  if (hoje.length) {
    const ult = hoje[hoje.length - 1];
    if (ult.rpe == null || alvo.rpeAlvo == null) return null;
    const dif = ult.rpe - alvo.rpeAlvo;
    if (Math.abs(dif) < 1) return null;
    const rm = e1rmComRpe(ult);
    const reps = Math.min(Math.max(ult.reps, alvo.repsMin), alvo.repsMax);
    let kg = rm ? arredondar(cargaPara(rm, reps, alvo.rpeAlvo), salto) : ult.kg + (dif > 0 ? -salto : salto);
    if (dif > 0) kg = Math.min(kg, ult.kg - salto);
    else kg = Math.max(kg, ult.kg + salto);
    kg = Math.max(0, kg);
    return {
      kg,
      reps,
      direcao: dif > 0 ? 'descer' : 'subir',
      motivo: `A última Série ficou em RPE ${fmtRpe(ult.rpe)}, ${dif > 0 ? 'acima' : 'abaixo'} do alvo ${fmtRpe(alvo.rpeAlvo)}.`,
    };
  }

  const ref = opcoes.ultimaVez ? seriesEfetivas(opcoes.ultimaVez).filter((s) => s.tipo === 'normal' || s.tipo === 'falha') : [];
  if (!ref.length) return null;

  // A Série de referência é a mais pesada da última vez (a primeira entre as de carga igual).
  const kgRef = Math.max(...ref.map((s) => s.kg));
  const doTopo = ref.filter((s) => s.kg === kgRef);
  const repsRef = Math.min(...doTopo.map((s) => s.reps));
  const rpes = doTopo.map((s) => s.rpe).filter((r): r is number => r != null);
  const rpeRef = rpes.length ? media(rpes) : undefined;
  const todasNoTopo = doTopo.every((s) => s.reps >= alvo.repsMax);

  let sug: Sugestao;
  const comRpe = rpeRef != null && alvo.rpeAlvo != null;
  const dif = comRpe ? rpeRef! - alvo.rpeAlvo! : 0;
  const rm = comRpe ? e1rmComRpe({ tipo: 'normal', kg: kgRef, reps: repsRef, rpe: rpeRef, feitaEm: 0 }) : null;
  const txtRef = `${fmtKg(kgRef)} kg × ${repsRef}${rpeRef != null ? ` @ ${fmtRpe(Math.round(rpeRef * 2) / 2)}` : ''}`;

  if (repsRef < alvo.repsMin || (comRpe && dif >= 1)) {
    const reps = alvo.repsMin;
    let kg = rm ? arredondar(cargaPara(rm, reps, alvo.rpeAlvo!), salto) : kgRef - salto;
    kg = Math.max(0, Math.min(kg, kgRef - salto));
    sug = {
      kg,
      reps,
      direcao: 'descer',
      motivo: repsRef < alvo.repsMin
        ? `Da última vez (${txtRef}) ficaste abaixo das ${alvo.repsMin} reps do alvo.`
        : `Da última vez (${txtRef}) o esforço passou o RPE alvo ${fmtRpe(alvo.rpeAlvo!)}.`,
    };
  } else if ((todasNoTopo && (!comRpe || dif <= 0)) || (comRpe && dif <= -1)) {
    const reps = todasNoTopo ? alvo.repsMin : Math.min(repsRef, alvo.repsMax);
    let kg = rm ? arredondar(cargaPara(rm, reps, alvo.rpeAlvo!), salto) : kgRef + salto;
    kg = Math.max(kg, kgRef + salto);
    // Sem RPE, sobe só um salto de cada vez.
    if (!rm) kg = kgRef + salto;
    sug = {
      kg,
      reps,
      direcao: 'subir',
      motivo: todasNoTopo
        ? `Da última vez (${txtRef}) chegaste ao topo da gama${comRpe ? ' sem passar o RPE alvo' : ''}.`
        : `Da última vez (${txtRef}) ficaste abaixo do RPE alvo ${fmtRpe(alvo.rpeAlvo!)}.`,
    };
  } else {
    sug = {
      kg: kgRef,
      reps: Math.min(repsRef + 1, alvo.repsMax),
      direcao: 'manter',
      motivo: `Da última vez: ${txtRef}. Mantém a carga e tenta mais uma repetição.`,
    };
  }

  const est = estagnacao(opcoes.historico);
  if (est) sug.deload = est;
  return sug;
}

/** Estagnação: a 1RM estimada não melhorou nas últimas 3 Sessões face ao melhor anterior. */
export function estagnacao(historico: PontoExercicio[]): string | undefined {
  const rms = historico.map((p) => p.e1rm).filter((v): v is number => v != null);
  if (rms.length < 4) return undefined;
  const melhorAntes = Math.max(...rms.slice(0, -3));
  const recentes = rms.slice(-3);
  if (recentes.every((v) => v <= melhorAntes)) {
    return 'Sem progresso na 1RM estimada nas últimas 3 vezes. Considera um Deload: cerca de 10% menos carga e metade das Séries, e depois retoma.';
  }
  return undefined;
}
