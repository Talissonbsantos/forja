import type { Bloco, Exercicio, ExercicioNaSessao, Rotina, Serie, Sessao, SerieAlvo } from './db';
import { novoId } from './db';
import { blocosDaRotina, passosDaSessao } from './circuitos';

/** Cores de têmpera: só para RPE (ver regras de design). */
export function corTempera(rpe?: number): { fundo: string; texto: string; nome: string } | null {
  if (rpe == null) return null;
  if (rpe <= 6) return { fundo: 'var(--palha)', texto: 'var(--sobre-palha)', nome: 'palha' };
  if (rpe < 8) return { fundo: 'var(--bronze)', texto: '#FFFFFF', nome: 'bronze' };
  if (rpe < 9) return { fundo: 'var(--purpura)', texto: '#FFFFFF', nome: 'púrpura' };
  return { fundo: 'var(--azul)', texto: '#FFFFFF', nome: 'azul' };
}

export const fmtKg = (kg: number) => String(Math.round(kg * 100) / 100).replace('.', ',');

export const fmtRpe = (rpe: number) => String(rpe).replace('.', ',');

export const fmtAlvo = (a: SerieAlvo) =>
  `${a.repsMin === a.repsMax ? a.repsMin : `${a.repsMin}–${a.repsMax}`}${a.rpeAlvo ? ` @ ${fmtRpe(a.rpeAlvo)}` : ''}`;

/** Séries efetivas: excluem aquecimentos (contam para volume e recordes). */
export const seriesEfetivas = (series: Serie[]) => series.filter((s) => s.tipo !== 'aquecimento');

/** A última Sessão terminada em que o Exercício foi feito, com as suas Séries. */
export function ultimaVez(sessoes: Sessao[], exercicioId: string, excetoSessaoId?: string): { data: number; series: Serie[] } | null {
  const ordenadas = sessoes
    .filter((s) => s.fim && s.id !== excetoSessaoId)
    .sort((a, b) => b.inicio - a.inicio);
  for (const s of ordenadas) {
    const e = s.exercicios.find((x) => x.exercicioId === exercicioId && x.series.length > 0);
    if (e) return { data: s.inicio, series: e.series };
  }
  return null;
}

/** Valores iniciais para a próxima Série: a Série anterior desta Sessão, senão a da última vez, senão vazio. */
export function proposta(e: ExercicioNaSessao, anterior: { series: Serie[] } | null): { kg: number; reps: number } {
  const n = e.series.length;
  const ultima = e.series[n - 1];
  if (ultima) return { kg: ultima.kg, reps: ultima.reps };
  const ref = anterior ? seriesEfetivas(anterior.series)[0] ?? anterior.series[0] : undefined;
  if (ref) return { kg: ref.kg, reps: ref.reps };
  const alvo = e.alvo?.[0];
  return { kg: 20, reps: alvo ? alvo.repsMax : 8 };
}

export function sessaoDeRotina(r: Rotina): Sessao {
  return {
    id: novoId(),
    nome: r.nome,
    rotinaId: r.id,
    inicio: Date.now(),
    exercicios: r.blocos.flatMap((b) =>
      b.formato !== 'series' ? [] : b.exercicios.map((e) => ({ exercicioId: e.exercicioId, alvo: e.series, descansoSeg: e.descansoSeg, series: [], parte: b.parte })),
    ),
    blocos: blocosDaRotina(r),
  };
}

export function sessaoLivre(): Sessao {
  return { id: novoId(), nome: 'Sessão livre', inicio: Date.now(), exercicios: [] };
}

/**
 * Transforma uma Sessão (por exemplo livre) numa Rotina: uma Série alvo por Série feita, cada Exercício no seu Bloco;
 * os Blocos cronometrados passam tal como foram planeados.
 */
export function rotinaDeSessao(s: Sessao, nome: string): Rotina {
  const blocos: Bloco[] = passosDaSessao(s).flatMap((p): Bloco[] => {
    if (p.tipo === 'bloco') return [{ ...structuredClone(s.blocos![p.i].plano), id: novoId() }];
    const e = s.exercicios[p.i];
    if (!e.series.length) return [];
    return [{
      id: novoId(),
      formato: 'series',
      exercicios: [
        {
          exercicioId: e.exercicioId,
          descansoSeg: e.descansoSeg,
          series: e.series.map((x) => ({ tipo: x.tipo, repsMin: x.reps, repsMax: x.reps, rpeAlvo: x.rpe })),
        },
      ],
    }];
  });
  return { id: novoId(), nome, criadaEm: Date.now(), blocos };
}

/** Volume da Sessão em kg (Séries efetivas). */
export const volumeSessao = (s: Sessao) =>
  s.exercicios.reduce((t, e) => t + seriesEfetivas(e.series).reduce((u, x) => u + x.kg * x.reps, 0), 0);

export const contarSeries = (s: Sessao) => s.exercicios.reduce((t, e) => t + seriesEfetivas(e.series).length, 0);

export function duracao(inicio: number, fim = Date.now()) {
  const min = Math.max(0, Math.round((fim - inicio) / 60000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}

export const nomeDoExercicio = (lista: Exercicio[] | undefined, id: string) =>
  lista?.find((e) => e.id === id)?.nome ?? 'Exercício removido';
