import type { Bloco, Exercicio, Fase, NivelTreino, Objetivo, Programa, Rotina, SemanaPrograma, SerieAlvo, Sessao } from './db';
import { seriesEfetivas } from './logica';
import { estagnacao, historicoExercicio } from './progresso';

// Passo 6: periodização dos Programas segundo "The Muscle and Strength Pyramid" (Eric Helms).
// - Iniciante: progressão de Sessão para Sessão, a semana repete-se, Deload só perante estagnação.
// - Intermédio: progressão semanal (RPE e séries sobem ao longo do bloco), Deload a cada 4 a 6 semanas.
// - Avançado: periodização por blocos (acumulação → intensificação → realização) e Deload a cada 4 a 6 semanas.
// - Deload: cerca de metade das séries e RPE mais baixo. Pico (taper): metade das séries, menos reps, carga alta.

export const NOMES_OBJETIVO: Record<Objetivo, string> = {
  hipertrofia: 'Hipertrofia',
  forca: 'Força',
  potencia: 'Potência',
  powerbuilding: 'Powerbuilding',
  hyrox: 'Hyrox (híbrido)',
};

export const DESCRICAO_OBJETIVO: Record<Objetivo, string> = {
  hipertrofia: '10 a 20 Séries efetivas por músculo por semana, sobretudo 6 a 12 reps (algumas até 20), RPE 7 a 9 e cada músculo 2 vezes por semana.',
  forca: 'Exercícios principais a 3 a 6 reps e RPE 7 a 9, mais acessórios a 6 a 12 reps para manter o volume.',
  potencia: 'Movimentos explosivos e saltos a poucas reps, longe da falha (RPE 6 a 8) e com descansos longos, mais força de base.',
  powerbuilding: 'Força nos exercícios principais (3 a 5 reps) e hipertrofia nos acessórios (8 a 20 reps).',
  hyrox: 'Força 3 a 6 reps nos básicos, mais corrida intervalada e circuitos com as estações Hyrox.',
};

export const NOMES_NIVEL: Record<NivelTreino, string> = { iniciante: 'Iniciante', intermedio: 'Intermédio', avancado: 'Avançado' };

export const DESCRICAO_NIVEL: Record<NivelTreino, string> = {
  iniciante: 'Progressão de Sessão para Sessão: a semana repete-se e a carga sobe sempre que cumpres as reps no RPE alvo. Deload só se estagnares.',
  intermedio: 'Progressão semanal: o RPE alvo e as séries sobem ao longo do bloco (RPE 7, 8, 9) e segue-se um Deload.',
  avancado: 'Periodização por blocos: acumulação (mais séries e reps, RPE mais baixo), depois intensificação (menos reps, mais carga) e Deload.',
};

export const NOMES_FASE: Record<Fase, string> = {
  base: 'Base',
  acumulacao: 'Acumulação',
  intensificacao: 'Intensificação',
  realizacao: 'Realização',
  pico: 'Pico',
  deload: 'Deload',
};

export const DESCRICAO_FASE: Record<Fase, string> = {
  base: 'Mesmo volume e esforço todas as semanas; a carga sobe Sessão a Sessão.',
  acumulacao: 'Mais volume e um pouco mais de reps, com RPE mais baixo, para acumular trabalho.',
  intensificacao: 'Menos reps e RPE mais alto: a carga sobe.',
  realizacao: 'Poucas reps muito pesadas, com menos séries, para expressar a força.',
  pico: 'Taper antes de um teste ou prova: metade das séries, poucas reps e carga alta.',
  deload: 'Recuperar: metade das séries e RPE 2 pontos abaixo. A seguir retoma-se.',
};

const W = (fase: Fase, seriesDelta: number, repsDelta: number, rpeDelta: number, fatorSeries?: number): SemanaPrograma =>
  fatorSeries == null ? { fase, seriesDelta, repsDelta, rpeDelta } : { fase, seriesDelta, repsDelta, rpeDelta, fatorSeries };

export const semanaDeload = (): SemanaPrograma => W('deload', 0, 0, -2, 0.5);
export const semanaPico = (): SemanaPrograma => W('pico', 0, -2, 0, 0.5);

/** Ondas semanais do Intermédio, por Objetivo (do início ao fim do bloco). */
function ondaIntermedio(objetivo: Objetivo): SemanaPrograma[] {
  switch (objetivo) {
    case 'forca':
    case 'powerbuilding':
      return [W('acumulacao', 1, 2, -1), W('intensificacao', 0, 0, 0), W('realizacao', 0, -2, 1)];
    case 'potencia':
      return [W('acumulacao', 0, 0, -1), W('acumulacao', 1, 0, -1), W('intensificacao', 0, -1, 0)];
    default:
      return [W('acumulacao', 0, 0, -1), W('acumulacao', 1, 0, 0), W('intensificacao', 1, 0, 1)];
  }
}

/** Semanas de treino de um bloco Avançado com `n` semanas (sem o Deload). */
function blocoAvancado(objetivo: Objetivo, n: number): SemanaPrograma[] {
  const forca = objetivo === 'forca' || objetivo === 'powerbuilding';
  const potencia = objetivo === 'potencia';
  const realizacao = forca && n >= 4 ? 1 : 0;
  const acum = Math.max(1, Math.ceil((n - realizacao) * 0.6));
  const intens = n - realizacao - acum;
  const semanas: SemanaPrograma[] = [];
  for (let i = 0; i < acum; i++) {
    // O volume sobe ao longo da acumulação (sobrecarga progressiva de volume).
    const extra = acum > 1 && i >= acum / 2 ? 2 : 1;
    semanas.push(potencia ? W('acumulacao', extra, 0, -1) : W('acumulacao', extra, 2, -1));
  }
  for (let i = 0; i < intens; i++) semanas.push(W('intensificacao', 0, forca ? -2 : -1, potencia ? 0 : 1));
  if (realizacao) semanas.push(W('realizacao', -1, -3, 1));
  return semanas;
}

/** Quantos blocos (cada um termina num Deload) cabem em `n` semanas: um Deload a cada 4 a 6 semanas. */
const nBlocos = (n: number) => Math.max(1, Math.round(n / 5));

/**
 * Semanas de um Programa para um Objetivo, Nível e duração.
 * Com `pico`, a última semana é um taper (Pico) em vez de Deload, para acabar num teste ou numa prova.
 */
export function semanasModelo(objetivo: Objetivo, nivel: NivelTreino, n: number, pico = false): SemanaPrograma[] {
  n = Math.max(1, Math.min(16, Math.round(n)));
  const fim = () => (pico ? semanaPico() : semanaDeload());
  if (nivel === 'iniciante') {
    const semanas = Array.from({ length: n }, () => W('base', 0, 0, 0));
    // Iniciantes: Deload só no fim de Programas longos (ou Pico se pedido); antes disso, só perante estagnação.
    if (n >= 3 && (pico || n >= 8)) semanas[n - 1] = fim();
    return semanas;
  }
  if (n < 3) return Array.from({ length: n }, () => (nivel === 'intermedio' ? ondaIntermedio(objetivo)[1] : W('acumulacao', 1, 0, -1)));
  const blocos = nBlocos(n);
  const semanas: SemanaPrograma[] = [];
  let restantes = n;
  for (let b = 0; b < blocos; b++) {
    const tamanho = Math.round(restantes / (blocos - b));
    restantes -= tamanho;
    const treino = tamanho - 1;
    if (nivel === 'intermedio') {
      const onda = ondaIntermedio(objetivo);
      for (let j = 0; j < treino; j++) semanas.push({ ...onda[Math.floor((j * onda.length) / treino)] });
    } else {
      semanas.push(...blocoAvancado(objetivo, treino));
    }
    semanas.push(b === blocos - 1 ? fim() : semanaDeload());
  }
  return semanas;
}

const sinal = (n: number) => (n > 0 ? `+${String(n).replace('.', ',')}` : String(n).replace('.', ',').replace('-', '−'));

/** "+1 série por exercício, reps +2, RPE −1". */
export function descreverSemana(s: SemanaPrograma): string {
  const partes: string[] = [];
  if (s.fatorSeries != null && s.fatorSeries !== 1) partes.push(s.fatorSeries === 0.5 ? 'metade das séries' : `${Math.round(s.fatorSeries * 100)}% das séries`);
  if (s.seriesDelta) partes.push(`${sinal(s.seriesDelta)} ${Math.abs(s.seriesDelta) === 1 ? 'série' : 'séries'} por exercício`);
  if (s.repsDelta) partes.push(`reps ${sinal(s.repsDelta)}`);
  if (s.rpeDelta) partes.push(`RPE ${sinal(s.rpeDelta)}`);
  return partes.length ? partes.join(', ').replace(/^./, (c) => c.toUpperCase()) : 'Como nas Rotinas';
}

// ---------- Aplicar a semana às Rotinas ----------

/** Séries alvo de um Exercício ajustadas à semana. Os aquecimentos ficam como estão. */
export function ajustarSeries(series: SerieAlvo[], s: SemanaPrograma): SerieAlvo[] {
  const aquecimento = series.filter((x) => x.tipo === 'aquecimento');
  const efetivas = series.filter((x) => x.tipo !== 'aquecimento');
  if (!efetivas.length) return series.map((x) => ({ ...x }));
  const n = Math.max(1, Math.round(efetivas.length * (s.fatorSeries ?? 1)) + s.seriesDelta);
  const modelo = efetivas.filter((x) => x.tipo === 'normal').pop() ?? efetivas[efetivas.length - 1];
  const lista = efetivas.slice(0, n);
  while (lista.length < n) lista.push({ ...modelo });
  const ajustadas = lista.map((x) => {
    const repsMin = Math.max(1, x.repsMin + s.repsDelta);
    const repsMax = Math.max(repsMin, x.repsMax + s.repsDelta);
    const r: SerieAlvo = { ...x, repsMin, repsMax };
    if (x.rpeAlvo != null) r.rpeAlvo = Math.min(10, Math.max(5, Math.round((x.rpeAlvo + s.rpeDelta) * 2) / 2));
    return r;
  });
  return [...aquecimento.map((x) => ({ ...x })), ...ajustadas];
}

/** Bloco ajustado à semana: Séries como acima; nos Deloads e no Pico os circuitos e o cardio também encolhem. */
function ajustarBloco(b: Bloco, s: SemanaPrograma): Bloco {
  if (b.formato === 'series') return { ...b, exercicios: b.exercicios.map((e) => ({ ...e, series: ajustarSeries(e.series, s) })) };
  const f = s.fatorSeries ?? 1;
  if (f >= 1) return structuredClone(b);
  if (b.formato === 'cardio') {
    return { ...b, duracaoSeg: b.duracaoSeg != null ? Math.round(b.duracaoSeg * f) : undefined, distanciaM: b.distanciaM != null ? Math.round(b.distanciaM * f) : undefined };
  }
  if (b.formato === 'circuito' || b.formato === 'emom' || b.formato === 'intervalos' || b.formato === 'fortime') {
    if (b.hyrox) return structuredClone(b);
    const c = structuredClone(b);
    if ((c.series ?? 1) > 1) c.series = Math.max(1, Math.round((c.series ?? 1) * f));
    else c.rondas = Math.max(1, Math.round(c.rondas * f));
    return c;
  }
  if (b.formato === 'amrap') return { ...b, duracaoSeg: b.duracaoSeg ? Math.round((b.duracaoSeg * f) / 60) * 60 || 60 : b.duracaoSeg };
  return structuredClone(b);
}

/** Rotina com os ajustes da semana (para começar a Sessão). O id e o nome não mudam. */
export function ajustarRotina(r: Rotina, s: SemanaPrograma): Rotina {
  return { ...r, blocos: r.blocos.map((b) => ajustarBloco(b, s)) };
}

// ---------- Avanço do Programa ----------

export interface Posicao {
  semana: number;
  dia: number;
  turno: number;
}

const chave = (p: { semana: number; dia: number; turno?: number }) => `${p.semana}:${p.dia}:${p.turno ?? 0}`;

/** Todas as Sessões do Programa, por ordem. */
export function sessoesDoPrograma(p: Programa): Posicao[] {
  const lista: Posicao[] = [];
  p.semanas.forEach((_, semana) => p.dias.forEach((d, dia) => d.rotinas.forEach((_r, turno) => lista.push({ semana, dia, turno }))));
  return lista;
}

/** Sessões do Programa já feitas (terminadas) ou saltadas. */
export function feitasDoPrograma(p: Programa, sessoes: Sessao[]): Set<string> {
  const feitas = new Set(p.saltados.map(chave));
  for (const s of sessoes) if (s.fim && s.programa?.id === p.id) feitas.add(chave(s.programa));
  return feitas;
}

/**
 * Próxima Sessão do Programa: a primeira, pela ordem, que ainda não foi feita nem saltada.
 * O Programa avança em sequência e não pelo calendário: se falhares um dia, a seguir propõe a Rotina pendente.
 */
export function proximaSessao(p: Programa, sessoes: Sessao[]): Posicao | null {
  const feitas = feitasDoPrograma(p, sessoes);
  return sessoesDoPrograma(p).find((x) => !feitas.has(chave(x))) ?? null;
}

export function progressoPrograma(p: Programa, sessoes: Sessao[]) {
  const todas = sessoesDoPrograma(p);
  const feitas = feitasDoPrograma(p, sessoes);
  return { feitas: todas.filter((x) => feitas.has(chave(x))).length, total: todas.length };
}

export const programaAtivo = (programas: Programa[]) =>
  programas.filter((p) => p.iniciadoEm && !p.terminadoEm).sort((a, b) => b.iniciadoEm! - a.iniciadoEm!)[0];

/** Insere uma semana de Deload a seguir à semana `depoisDe` (contada a partir de 0). */
export function inserirDeload(p: Programa, depoisDe: number): Programa {
  const semanas = [...p.semanas];
  semanas.splice(depoisDe + 1, 0, semanaDeload());
  return { ...p, semanas };
}

/** Exercícios das Rotinas do Programa sem progresso na 1RM estimada nas últimas 3 vezes. */
export function exerciciosEstagnados(p: Programa, rotinas: Rotina[], sessoes: Sessao[]): string[] {
  const ids = new Set<string>();
  for (const d of p.dias) {
    for (const rid of d.rotinas) {
      const r = rotinas.find((x) => x.id === rid);
      r?.blocos.forEach((b) => b.formato === 'series' && b.exercicios.forEach((e) => ids.add(e.exercicioId)));
    }
  }
  return [...ids].filter((id) => estagnacao(historicoExercicio(sessoes, id)));
}

/**
 * Sugestão de Deload por estagnação: 2 ou mais exercícios do Programa parados,
 * e nem esta semana nem a próxima já são de Deload ou Pico.
 */
export function sugerirDeload(p: Programa, rotinas: Rotina[], sessoes: Sessao[]): { semana: number; exercicios: string[] } | null {
  const pos = proximaSessao(p, sessoes);
  if (!pos) return null;
  const leve = (i: number) => ['deload', 'pico'].includes(p.semanas[i]?.fase ?? '');
  if (leve(pos.semana) || leve(pos.semana + 1)) return null;
  const parados = exerciciosEstagnados(p, rotinas, sessoes);
  return parados.length >= 2 ? { semana: pos.semana, exercicios: parados } : null;
}

// ---------- Volume planeado ----------

/** Séries efetivas planeadas por músculo numa semana do Programa (só Blocos de Séries). */
export function volumePlaneado(p: Programa, semana: number, rotinas: Rotina[], exercicios: Exercicio[]): { musculo: string; series: number }[] {
  const s = p.semanas[semana];
  const conta = new Map<string, number>();
  if (!s) return [];
  for (const d of p.dias) {
    for (const rid of d.rotinas) {
      const r = rotinas.find((x) => x.id === rid);
      if (!r) continue;
      for (const b of ajustarRotina(r, s).blocos) {
        if (b.formato !== 'series') continue;
        for (const e of b.exercicios) {
          const m = exercicios.find((x) => x.id === e.exercicioId)?.musculo ?? 'Outro';
          if (m === 'Corpo inteiro' && exercicios.find((x) => x.id === e.exercicioId)?.padrao === 'Cardio') continue;
          const n = e.series.filter((x) => x.tipo !== 'aquecimento').length;
          conta.set(m, (conta.get(m) ?? 0) + n);
        }
      }
    }
  }
  return [...conta].filter(([, n]) => n > 0).map(([musculo, series]) => ({ musculo, series })).sort((a, b) => b.series - a.series);
}

// ---------- Duração estimada ----------

/** Minutos estimados de uma Rotina: ~40 s por Série mais o descanso, e a duração prevista dos Blocos. */
export function minutosEstimados(r: Rotina): number {
  let seg = 0;
  for (const b of r.blocos) {
    switch (b.formato) {
      case 'series':
        for (const e of b.exercicios) for (const s of e.series) seg += s.tipo === 'aquecimento' ? 60 : 40 + e.descansoSeg;
        break;
      case 'amrap':
        seg += b.duracaoSeg ?? 600;
        break;
      case 'emom':
        seg += (b.series ?? 1) * b.rondas * (b.intervaloSeg ?? 60) + ((b.series ?? 1) - 1) * (b.descansoSeriesSeg ?? 0);
        break;
      case 'intervalos':
        seg += (b.series ?? 1) * b.rondas * ((b.trabalhoSeg ?? 20) + (b.descansoSeg ?? 10)) + ((b.series ?? 1) - 1) * (b.descansoSeriesSeg ?? 0);
        break;
      case 'circuito':
      case 'fortime':
        seg += b.duracaoSeg ?? b.rondas * (b.itens.length * 60 + (b.descansoSeg ?? 0));
        break;
      case 'lista':
        seg += b.itens.length * 45;
        break;
      case 'cardio':
        seg += b.duracaoSeg ?? 1200;
        break;
      case 'combate':
        seg += b.rondas * (b.rondaSeg + b.descansoSeg);
        break;
    }
  }
  return Math.max(5, Math.round(seg / 300) * 5);
}

export const contarEfetivas = (series: SerieAlvo[]) => seriesEfetivas(series.map((s) => ({ ...s, kg: 0, reps: 0, feitaEm: 0 }))).length;
