import type {
  Bloco,
  BlocoCronometrado,
  BlocoNaSessao,
  DivisaoHyrox,
  Parte,
  PlanoBloco,
  Exercicio,
  FormatoBloco,
  FormatoCronometrado,
  ItemBloco,
  Rotina,
  Sessao,
  Unidade,
} from './db';
import { novoId } from './db';
import { fmtDistancia, fmtDuracao, modalidade } from './cardio';
import { fmtRondas, tituloCombate } from './combate';

// Passo 3: Blocos cronometrados (Circuito, AMRAP, EMOM, For Time, Intervalos) e Hyrox.

export const NOMES_FORMATO: Record<FormatoBloco, string> = {
  series: 'Séries',
  circuito: 'Circuito',
  amrap: 'AMRAP',
  emom: 'EMOM',
  fortime: 'For Time',
  intervalos: 'Tabata / Intervalos',
  lista: 'Mobilidade',
  cardio: 'Cardio',
  combate: 'Artes marciais',
};

export const DESCRICAO_FORMATO: Record<FormatoCronometrado, string> = {
  circuito: 'Rondas seguidas, com descanso opcional entre rondas.',
  amrap: 'O máximo de rondas no tempo dado.',
  emom: 'No início de cada intervalo, faz o trabalho e descansa o resto.',
  fortime: 'Tudo o mais depressa possível, com tempo limite opcional.',
  intervalos: 'Trabalho e descanso fixos, ronda após ronda (ex.: Tabata).',
};

export const NOMES_UNIDADE: Record<Unidade, string> = { reps: 'reps', m: 'm', cal: 'cal', s: 's' };

/** Segundos de contagem antes de o relógio arrancar. */
export const PREPARACAO_SEG = 5;

const CRONOMETRADOS: FormatoBloco[] = ['circuito', 'amrap', 'emom', 'fortime', 'intervalos'];
export const eCronometrado = (b: Bloco): b is BlocoCronometrado => CRONOMETRADOS.includes(b.formato);

/** Ids dos Exercícios de um Bloco, de qualquer formato. */
export const exerciciosDoBloco = (b: Bloco): string[] =>
  b.formato === 'series' ? b.exercicios.map((e) => e.exercicioId) : b.formato === 'cardio' || b.formato === 'combate' ? [] : b.itens.map((i) => i.exercicioId);

export const PARTES: { id: Parte; nome: string }[] = [
  { id: 'aquecimento', nome: 'Aquecimento e mobilidade' },
  { id: 'principal', nome: 'Parte principal' },
  { id: 'final', nome: 'Final' },
];
export const parteDe = (b: { parte?: Parte }): Parte => b.parte ?? 'principal';
const ORDEM_PARTE: Record<Parte, number> = { aquecimento: 0, principal: 1, final: 2 };

/** Blocos pela ordem do dia: aquecimento, parte principal, final (mantendo a ordem dentro de cada parte). */
export const ordenarPorParte = <T extends { parte?: Parte }>(blocos: T[]): T[] =>
  blocos.map((b, i) => ({ b, i })).sort((x, y) => ORDEM_PARTE[parteDe(x.b)] - ORDEM_PARTE[parteDe(y.b)] || x.i - y.i).map((x) => x.b);

/** Unidade natural de um Exercício num Bloco: metros para corrida e ergómetros, repetições no resto. */
export function unidadePadrao(e: Pick<Exercicio, 'padrao' | 'equipamento'> | undefined): Unidade {
  if (e?.padrao === 'Cardio' && e.equipamento !== 'Corda') return 'm';
  if (e?.padrao === 'Transporte') return 'm';
  if (e?.padrao === 'Mobilidade') return 's';
  return 'reps';
}

export function novoBloco(formato: FormatoCronometrado): BlocoCronometrado {
  const base = { id: novoId(), formato, itens: [] as ItemBloco[] };
  switch (formato) {
    case 'circuito':
      return { ...base, rondas: 3, descansoSeg: 60 };
    case 'amrap':
      return { ...base, rondas: 0, duracaoSeg: 12 * 60 };
    case 'emom':
      return { ...base, rondas: 10, intervaloSeg: 60, series: 1, alternar: true };
    case 'fortime':
      return { ...base, rondas: 1, duracaoSeg: 20 * 60 };
    case 'intervalos':
      return { ...base, rondas: 8, trabalhoSeg: 20, descansoSeg: 10, series: 1, descansoSeriesSeg: 60, alternar: true };
  }
}

/** Tempo em m:ss, ou h:mm:ss acima de uma hora. */
export function fmtTempo(seg: number): string {
  const s = Math.max(0, Math.round(seg));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** Lê "m:ss", "h:mm:ss" ou só segundos. */
export function lerTempo(texto: string): number | null {
  const partes = texto.trim().split(':');
  if (!partes.length || partes.some((p) => !/^\d+$/.test(p)) || partes.length > 3) return null;
  return partes.reduce((t, p) => t * 60 + Number(p), 0);
}

export function fmtItem(item: ItemBloco, nome: string): string {
  const kg = item.kg ? ` (${String(item.kg).replace('.', ',')} kg)` : '';
  if (!item.quantidade) return `${nome}${kg}`;
  const qtd = item.unidade === 'reps' ? `${item.quantidade}` : `${item.quantidade} ${NOMES_UNIDADE[item.unidade]}`;
  return `${qtd} ${nome}${kg}`;
}

/** Resumo do formato de um Bloco, como "AMRAP 12 min" ou "Tabata 8 × 20 s / 10 s". */
export function resumoFormato(b: BlocoCronometrado): string {
  const min = (s?: number) => (s && s % 60 === 0 ? `${s / 60} min` : fmtTempo(s ?? 0));
  switch (b.formato) {
    case 'circuito':
      return `${b.rondas} rondas${b.descansoSeg ? `, ${b.descansoSeg} s de descanso` : ''}`;
    case 'amrap':
      return `AMRAP ${min(b.duracaoSeg)}`;
    case 'emom':
      return (b.intervaloSeg === 60 ? `EMOM ${b.rondas} min` : `A cada ${min(b.intervaloSeg)} × ${b.rondas}`) + textoSeries(b);
    case 'fortime':
      return `${b.hyrox ? 'Hyrox' : 'For Time'}${b.rondas > 1 ? `, ${b.rondas} rondas` : ''}${b.duracaoSeg ? `, limite ${min(b.duracaoSeg)}` : ''}`;
    case 'intervalos':
      return `${b.rondas} × ${b.trabalhoSeg} s / ${b.descansoSeg} s` + textoSeries(b);
  }
}

/** Quantas vezes se repete o Bloco inteiro (só EMOM e Intervalos). */
export const nSeries = (b: BlocoCronometrado) => (b.formato === 'emom' || b.formato === 'intervalos' ? Math.max(1, b.series ?? 1) : 1);

const textoSeries = (b: BlocoCronometrado) =>
  nSeries(b) > 1 ? `, ${nSeries(b)} séries${b.descansoSeriesSeg ? ` com ${b.descansoSeriesSeg} s entre séries` : ''}` : '';

/** Total de rondas previstas, contando todas as séries. */
export const rondasPrevistas = (b: BlocoCronometrado) => b.rondas * nSeries(b);

export const nomeDoBloco = (b: PlanoBloco) => {
  if (b.formato === 'cardio') return modalidade(b.tipo).nome;
  if (b.formato === 'combate') return tituloCombate(b);
  if (b.formato === 'lista') return b.nome?.trim() || 'Mobilidade';
  if (b.formato === 'intervalos' && !b.nome?.trim() && b.trabalhoSeg === 20 && b.descansoSeg === 10) return 'Tabata';
  return b.nome?.trim() || (b.hyrox ? `Hyrox ${NOMES_DIVISAO[b.hyrox]}` : NOMES_FORMATO[b.formato]);
};

/** Resumo de qualquer Bloco com resultado próprio. */
export function resumoPlano(b: PlanoBloco): string {
  if (b.formato === 'lista') return b.itens.length === 1 ? '1 exercício' : `${b.itens.length} exercícios`;
  if (b.formato === 'combate') return fmtRondas(b);
  if (b.formato === 'cardio') {
    const partes = [b.duracaoSeg ? fmtDuracao(b.duracaoSeg) : '', b.distanciaM ? fmtDistancia(b.distanciaM, b.tipo) : ''].filter(Boolean);
    return partes.length ? partes.join(', ') : 'Livre';
  }
  return resumoFormato(b);
}

// ── Relógio ──────────────────────────────────────────────────────────────

export type Fase = 'parado' | 'preparar' | 'trabalho' | 'descanso' | 'fim';

export interface EstadoRelogio {
  fase: Fase;
  /** Ronda em curso, a partir de 1 (EMOM e Intervalos); recomeça em cada série. */
  ronda: number;
  /** Série em curso, a partir de 1 (EMOM e Intervalos repetidos). */
  serie: number;
  /** A descansar entre séries. */
  entreSeries?: boolean;
  /** Segundos a mostrar no mostrador. */
  mostrador: number;
  /** O mostrador conta para trás. */
  decrescente: boolean;
  /** Fração da fase atual já decorrida, de 0 a 1. */
  progresso: number;
}

/** Milissegundos decorridos no relógio do Bloco, descontando pausas; negativo durante a preparação. */
export function decorrido(r: BlocoNaSessao, agora: number): number | null {
  if (r.inicio == null) return null;
  const ate = r.fim ?? r.pausadoEm ?? agora;
  return ate - r.inicio - (r.pausaMs ?? 0);
}

/** Duração prevista do Bloco em ms, ou null se não tem fim marcado pelo relógio. */
export function duracaoPrevistaMs(b: BlocoCronometrado): number | null {
  switch (b.formato) {
    case 'amrap':
      return (b.duracaoSeg ?? 0) * 1000;
    case 'emom':
    case 'intervalos': {
      const n = nSeries(b);
      return n * duracaoSerieMs(b) + (n - 1) * (b.descansoSeriesSeg ?? 0) * 1000;
    }
    case 'fortime':
      return b.duracaoSeg ? b.duracaoSeg * 1000 : null;
    case 'circuito':
      return null;
  }
}

/** Duração de uma série de EMOM ou Intervalos (sem descanso no fim). */
function duracaoSerieMs(b: BlocoCronometrado): number {
  return b.formato === 'emom'
    ? b.rondas * (b.intervaloSeg ?? 60) * 1000
    : (b.rondas * (b.trabalhoSeg ?? 0) + Math.max(0, b.rondas - 1) * (b.descansoSeg ?? 0)) * 1000;
}

/** Estado do relógio de um Bloco ao fim de `t` ms (negativo = a preparar). */
export function relogio(b: BlocoCronometrado, t: number | null): EstadoRelogio {
  const parado: EstadoRelogio = { fase: 'parado', ronda: 1, serie: 1, mostrador: 0, decrescente: false, progresso: 0 };
  if (t == null) return parado;
  if (t < 0) {
    return { fase: 'preparar', ronda: 1, serie: 1, mostrador: Math.ceil(-t / 1000), decrescente: true, progresso: 1 + t / (PREPARACAO_SEG * 1000) };
  }
  const total = duracaoPrevistaMs(b);
  if (total != null && t >= total) {
    return { fase: 'fim', ronda: Math.max(1, b.rondas), serie: nSeries(b), mostrador: b.formato === 'fortime' ? total / 1000 : 0, decrescente: b.formato !== 'fortime', progresso: 1 };
  }
  if (nSeries(b) > 1) {
    // Várias séries: descobre a série e o tempo dentro dela, ou o descanso entre séries.
    const d = duracaoSerieMs(b);
    const ciclo = d + (b.descansoSeriesSeg ?? 0) * 1000;
    const serie = Math.floor(t / ciclo) + 1;
    const dentro = t - (serie - 1) * ciclo;
    if (dentro >= d) {
      return { fase: 'descanso', entreSeries: true, ronda: b.rondas, serie, mostrador: Math.ceil((ciclo - dentro) / 1000), decrescente: true, progresso: (dentro - d) / (ciclo - d) };
    }
    return { ...relogio({ ...b, series: 1 }, dentro), serie };
  }
  switch (b.formato) {
    case 'amrap':
      return { fase: 'trabalho', ronda: 1, serie: 1, mostrador: Math.ceil((total! - t) / 1000), decrescente: true, progresso: t / total! };
    case 'emom': {
      const i = (b.intervaloSeg ?? 60) * 1000;
      const dentro = t % i;
      return { fase: 'trabalho', ronda: Math.floor(t / i) + 1, serie: 1, mostrador: Math.ceil((i - dentro) / 1000), decrescente: true, progresso: dentro / i };
    }
    case 'intervalos': {
      const w = (b.trabalhoSeg ?? 0) * 1000;
      const ciclo = w + (b.descansoSeg ?? 0) * 1000;
      const dentro = t % ciclo;
      const ronda = Math.floor(t / ciclo) + 1;
      return dentro < w
        ? { fase: 'trabalho', ronda, serie: 1, mostrador: Math.ceil((w - dentro) / 1000), decrescente: true, progresso: dentro / w }
        : { fase: 'descanso', ronda, serie: 1, mostrador: Math.ceil((ciclo - dentro) / 1000), decrescente: true, progresso: (dentro - w) / (ciclo - w) };
    }
    case 'fortime':
    case 'circuito':
      return { fase: 'trabalho', ronda: 1, serie: 1, mostrador: Math.floor(t / 1000), decrescente: false, progresso: total ? t / total : 0 };
  }
}

/** Descanso entre rondas de um Circuito: segundos que faltam, ou 0 se não está a descansar. */
export function descansoCircuito(r: BlocoNaSessao, t: number): number {
  const ultima = r.parciais?.at(-1);
  if (r.plano.formato !== 'circuito') return 0;
  const d = (r.plano.descansoSeg ?? 0) * 1000;
  if ( ultima == null || !d || r.fim != null) return 0;
  return t - ultima < d ? Math.ceil((d - (t - ultima)) / 1000) : 0;
}

/** Os sons a tocar quando o relógio passa do estado `antes` para `depois`. */
export function sinal(antes: EstadoRelogio, depois: EstadoRelogio): 'curto' | 'longo' | 'fim' | null {
  if (depois.fase === 'fim' && antes.fase !== 'fim') return 'fim';
  if (antes.fase !== depois.fase || antes.ronda !== depois.ronda || antes.serie !== depois.serie) {
    return antes.fase === 'parado' ? null : 'longo';
  }
  if (depois.decrescente && depois.mostrador !== antes.mostrador && depois.mostrador >= 1 && depois.mostrador <= 3) return 'curto';
  return null;
}

// ── Registo ──────────────────────────────────────────────────────────────

export const totalTrocos = (b: BlocoCronometrado) => b.itens.length * Math.max(1, b.rondas);

/** Troço seguinte de um For Time: qual item de que ronda. */
export function trocoAtual(r: BlocoNaSessao): { ronda: number; item: number } | null {
  const n = r.parciais?.length ?? 0;
  const b = r.plano;
  if (!eCronometrado(b) || !b.itens.length || n >= totalTrocos(b)) return null;
  return { ronda: Math.floor(n / b.itens.length) + 1, item: n % b.itens.length };
}

export function comecar(r: BlocoNaSessao, agora: number): BlocoNaSessao {
  return { plano: r.plano, depoisDe: r.depoisDe, inicio: agora + PREPARACAO_SEG * 1000, pausaMs: 0, rondas: 0, repsExtra: 0, parciais: [] };
}

export function pausar(r: BlocoNaSessao, agora: number): BlocoNaSessao {
  if (r.inicio == null || r.fim != null) return r;
  if (r.pausadoEm != null) return { ...r, pausadoEm: undefined, pausaMs: (r.pausaMs ?? 0) + (agora - r.pausadoEm) };
  return { ...r, pausadoEm: agora };
}

/** Fecha o Bloco: tempo final e, quando faltam, os valores por omissão de cada formato. */
export function terminar(r: BlocoNaSessao, agora: number, porTempo = false): BlocoNaSessao {
  const b = r.plano;
  if (!eCronometrado(b)) return { ...r, fim: r.pausadoEm ?? agora, pausadoEm: undefined };
  const total = duracaoPrevistaMs(b);
  const fim = porTempo && total != null && r.inicio != null ? r.inicio + (r.pausaMs ?? 0) + total : (r.pausadoEm ?? agora);
  const t = Math.max(0, decorrido({ ...r, pausadoEm: undefined, fim }, agora) ?? 0);
  const n = r.parciais?.length ?? 0;
  switch (b.formato) {
    case 'fortime': {
      const terminado = n >= totalTrocos(b);
      const cap = b.duracaoSeg;
      const tempoSeg = porTempo && cap ? cap : Math.round((terminado ? r.parciais!.at(-1)! : t) / 1000);
      return { ...r, fim, pausadoEm: undefined, tempoSeg, terminado, rondas: Math.floor(n / Math.max(1, b.itens.length)) };
    }
    case 'circuito':
      return { ...r, fim, pausadoEm: undefined, tempoSeg: Math.round((n >= b.rondas ? r.parciais!.at(-1)! : t) / 1000), rondas: n };
    case 'amrap':
      return { ...r, fim, pausadoEm: undefined };
    case 'emom':
    case 'intervalos': {
      const e = relogio(b, t);
      const feitas = porTempo ? rondasPrevistas(b) : (e.serie - 1) * b.rondas + (e.entreSeries ? b.rondas : Math.max(0, e.ronda - 1));
      return { ...r, fim, pausadoEm: undefined, rondas: feitas };
    }
  }
}

/** Marca uma ronda (AMRAP, Circuito) ou um troço (For Time) como feito. */
export function marcar(r: BlocoNaSessao, agora: number): BlocoNaSessao {
  const t = decorrido(r, agora);
  if (t == null || t < 0 || r.fim != null) return r;
  const parciais = [...(r.parciais ?? []), t];
  const b = r.plano;
  if (b.formato === 'amrap') return { ...r, parciais, rondas: parciais.length };
  const novo = { ...r, parciais, rondas: b.formato === 'circuito' ? parciais.length : r.rondas };
  const fimCircuito = b.formato === 'circuito' && parciais.length >= b.rondas;
  const fimForTime = b.formato === 'fortime' && parciais.length >= totalTrocos(b);
  return fimCircuito || fimForTime ? terminar(novo, agora) : novo;
}

export interface Pontuacao {
  texto: string;
  /** Valor para comparar resultados do mesmo Bloco. */
  valor: number;
  menorMelhor: boolean;
}

/** Resultado de um Bloco terminado em linguagem simples, como "5 rondas + 12 reps" ou "18:42". */
export function pontuacao(r: BlocoNaSessao): Pontuacao | null {
  const b = r.plano;
  if (r.fim == null || !eCronometrado(b)) return null;
  const rondas = r.rondas ?? 0;
  const extra = r.repsExtra ?? 0;
  const mais = extra ? ` + ${extra} ${extra === 1 ? 'rep' : 'reps'}` : '';
  const nRondas = (n: number) => (n === 1 ? '1 ronda' : `${n} rondas`);
  switch (b.formato) {
    case 'amrap':
      return { texto: `${nRondas(rondas)}${mais}`, valor: rondas * 10000 + extra, menorMelhor: false };
    case 'fortime':
      return r.terminado
        ? { texto: fmtTempo(r.tempoSeg ?? 0), valor: r.tempoSeg ?? 0, menorMelhor: true }
        : { texto: `${b.duracaoSeg && (r.tempoSeg ?? 0) >= b.duracaoSeg ? 'Fora de tempo' : 'Incompleto'}, ${b.rondas > 1 ? `${nRondas(rondas)}${mais}` : `${r.parciais?.length ?? 0} de ${totalTrocos(b)} troços${mais}`}`, valor: 1e7 - (r.parciais?.length ?? 0) * 10000 - extra, menorMelhor: true };
    case 'circuito':
      return rondas >= b.rondas
        ? { texto: `${nRondas(rondas)} em ${fmtTempo(r.tempoSeg ?? 0)}`, valor: r.tempoSeg ?? 0, menorMelhor: true }
        : { texto: `${rondas} de ${b.rondas} rondas`, valor: 1e7 - rondas, menorMelhor: true };
    case 'emom':
    case 'intervalos':
      return { texto: `${rondas} de ${rondasPrevistas(b)} rondas${mais}`, valor: rondas * 10000 + extra, menorMelhor: false };
  }
}

/** Melhor resultado anterior do mesmo Bloco (mesmo id na Rotina), em Sessões terminadas. */
export function melhorAnterior(sessoes: Sessao[], blocoId: string, excetoSessaoId?: string): { pontuacao: Pontuacao; data: number } | null {
  let melhor: { pontuacao: Pontuacao; data: number } | null = null;
  for (const s of sessoes) {
    if (!s.fim || s.id === excetoSessaoId) continue;
    for (const r of s.blocos ?? []) {
      if (r.plano.id !== blocoId) continue;
      const p = pontuacao(r);
      if (!p) continue;
      if (!melhor || (p.menorMelhor ? p.valor < melhor.pontuacao.valor : p.valor > melhor.pontuacao.valor)) melhor = { pontuacao: p, data: s.inicio };
    }
  }
  return melhor;
}

/** Histórico de cada Bloco cronometrado: um grupo por Bloco da Rotina, resultados do mais recente para o mais antigo. */
export function historicoBlocos(sessoes: Sessao[]) {
  const grupos = new Map<string, { plano: BlocoCronometrado; resultados: { data: number; sessaoId: string; pontuacao: Pontuacao; rpe?: number }[] }>();
  for (const s of [...sessoes].filter((x) => x.fim).sort((a, b) => b.inicio - a.inicio)) {
    for (const r of s.blocos ?? []) {
      const p = pontuacao(r);
      if (!p) continue;
      if (!eCronometrado(r.plano)) continue;
      const g = grupos.get(r.plano.id) ?? { plano: r.plano, resultados: [] };
      g.resultados.push({ data: s.inicio, sessaoId: s.id, pontuacao: p, rpe: r.rpe });
      grupos.set(r.plano.id, g);
    }
  }
  return [...grupos.values()];
}

// ── Sessão ───────────────────────────────────────────────────────────────

export type Passo = { tipo: 'exercicio'; i: number } | { tipo: 'bloco'; i: number };

/** A ordem dos Exercícios de Séries e dos Blocos cronometrados de uma Sessão, como na Rotina. */
export function passosDaSessao(s: Sessao): Passo[] {
  const blocos = s.blocos ?? [];
  const passos: Passo[] = [];
  for (let e = 0; e <= s.exercicios.length; e++) {
    blocos.forEach((b, i) => {
      if (b.depoisDe === e || (e === s.exercicios.length && b.depoisDe > e)) passos.push({ tipo: 'bloco', i });
    });
    if (e < s.exercicios.length) passos.push({ tipo: 'exercicio', i: e });
  }
  return passos;
}

/** Blocos da Sessão criada a partir de uma Rotina, cada um com a sua posição entre os Exercícios. */
export function blocosDaRotina(r: Rotina): BlocoNaSessao[] {
  let antes = 0;
  const blocos: BlocoNaSessao[] = [];
  for (const b of r.blocos) {
    if (b.formato === 'series') antes += b.exercicios.length;
    else blocos.push({ plano: structuredClone(b), depoisDe: antes });
  }
  return blocos;
}

export const blocoFeito = (r: BlocoNaSessao) => r.inicio != null || r.fim != null;

/** Sessão pronta a guardar: tira Exercícios sem Séries e Blocos não começados, mantendo a ordem. */
export function limparSessao(s: Sessao): Sessao {
  const exercicios: Sessao['exercicios'] = [];
  const blocos: BlocoNaSessao[] = [];
  for (const p of passosDaSessao(s)) {
    if (p.tipo === 'exercicio') {
      if (s.exercicios[p.i].series.length) exercicios.push(s.exercicios[p.i]);
    } else {
      const b = s.blocos![p.i];
      if (blocoFeito(b)) blocos.push({ ...b, depoisDe: exercicios.length });
    }
  }
  return { ...s, exercicios, blocos };
}

export const temRegisto = (s: Sessao) => s.exercicios.some((e) => e.series.length) || (s.blocos ?? []).some(blocoFeito);

// ── Hyrox ────────────────────────────────────────────────────────────────

export const NOMES_DIVISAO: Record<DivisaoHyrox, string> = {
  'open-m': 'Open masculino',
  'open-f': 'Open feminino',
  'pro-m': 'Pro masculino',
  'pro-f': 'Pro feminino',
};

/** Cargas oficiais da época 2025/26 (trenós com o peso do trenó; farmer carry por mão). */
const CARGAS_HYROX: Record<DivisaoHyrox, { push: number; pull: number; farmer: number; sandbag: number; wallBall: number }> = {
  'open-f': { push: 102, pull: 78, farmer: 16, sandbag: 10, wallBall: 4 },
  'open-m': { push: 152, pull: 103, farmer: 24, sandbag: 20, wallBall: 6 },
  'pro-f': { push: 152, pull: 103, farmer: 24, sandbag: 20, wallBall: 6 },
  'pro-m': { push: 202, pull: 153, farmer: 32, sandbag: 30, wallBall: 9 },
};

/** As 8 estações da prova, cada uma depois de 1 km de corrida. */
export function trocosHyrox(divisao: DivisaoHyrox): ItemBloco[] {
  const c = CARGAS_HYROX[divisao];
  const estacoes: ItemBloco[] = [
    { exercicioId: 'skierg', quantidade: 1000, unidade: 'm' },
    { exercicioId: 'sled-push', quantidade: 50, unidade: 'm', kg: c.push },
    { exercicioId: 'sled-pull', quantidade: 50, unidade: 'm', kg: c.pull },
    { exercicioId: 'burpee-com-salto-em-comprimento', quantidade: 80, unidade: 'm' },
    { exercicioId: 'remo-no-ergometro', quantidade: 1000, unidade: 'm' },
    { exercicioId: 'farmer-carry', quantidade: 200, unidade: 'm', kg: c.farmer },
    { exercicioId: 'afundos-com-sandbag', quantidade: 100, unidade: 'm', kg: c.sandbag },
    { exercicioId: 'wall-ball', quantidade: 100, unidade: 'reps', kg: c.wallBall },
  ];
  return estacoes.flatMap((e) => [{ exercicioId: 'corrida', quantidade: 1000, unidade: 'm' as const }, e]);
}

export function rotinaHyrox(divisao: DivisaoHyrox): Rotina {
  return {
    id: novoId(),
    nome: `Hyrox ${NOMES_DIVISAO[divisao]}`,
    criadaEm: Date.now(),
    blocos: [{ id: novoId(), formato: 'fortime', rondas: 1, hyrox: divisao, itens: trocosHyrox(divisao) }],
  };
}

export interface TrocoHyrox {
  exercicioId: string;
  corrida: boolean;
  /** Tempo do troço em segundos. */
  seg: number;
  /** Melhor tempo deste troço em Sessões anteriores do mesmo Bloco. */
  melhor?: number;
}

/** Tempos de cada troço de um For Time a partir dos parciais, com o melhor anterior de cada um. */
export function trocosDoResultado(r: BlocoNaSessao, anteriores: BlocoNaSessao[] = []): TrocoHyrox[] {
  const tempos = (x: BlocoNaSessao) => (x.parciais ?? []).map((p, i, a) => (p - (i ? a[i - 1] : 0)) / 1000);
  const melhores: number[] = [];
  for (const a of anteriores) {
    tempos(a).forEach((t, i) => {
      if (melhores[i] == null || t < melhores[i]) melhores[i] = t;
    });
  }
  const b = r.plano;
  if (!eCronometrado(b)) return [];
  const n = b.itens.length;
  return tempos(r).map((seg, i) => {
    const item = b.itens[i % n];
    return { exercicioId: item.exercicioId, corrida: item.exercicioId === 'corrida', seg, melhor: melhores[i] };
  });
}

/** Total de corrida e de estações de uma prova Hyrox. */
export function totaisHyrox(trocos: TrocoHyrox[]) {
  const soma = (f: (t: TrocoHyrox) => boolean) => trocos.filter(f).reduce((s, t) => s + t.seg, 0);
  return { corrida: soma((t) => t.corrida), estacoes: soma((t) => !t.corrida) };
}

/** Resultados anteriores do mesmo Bloco, para comparar troço a troço. */
export const resultadosAnteriores = (sessoes: Sessao[], blocoId: string, excetoSessaoId?: string) =>
  sessoes.filter((s) => s.fim && s.id !== excetoSessaoId).flatMap((s) => (s.blocos ?? []).filter((b) => b.plano.id === blocoId && b.fim != null));

/** EMOM e Intervalos com `alternar`: o exercício desta ronda, pela ordem da lista. */
export function itemDaRonda(b: BlocoCronometrado, ronda: number): number | null {
  if (!b.alternar || !b.itens.length || (b.formato !== 'emom' && b.formato !== 'intervalos')) return null;
  return (ronda - 1) % b.itens.length;
}
