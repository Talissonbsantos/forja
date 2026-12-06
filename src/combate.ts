import type { BlocoCombate, BlocoCronometrado, BlocoNaSessao, Combate, Drill, ModalidadeCombate, TipoCombate } from './db';
import { decorrido, relogio, sinal, type EstadoRelogio } from './circuitos';
import { inicioDaSemana } from './progresso';
import { fmtDuracao } from './cardio';

// Passo 5: artes marciais. Vocabulário: ver GLOSSARY.md (Sessão de combate, Drill, Temporizador de rondas).

export interface ModalidadeInfo {
  id: ModalidadeCombate;
  nome: string;
  /** Temporizador por omissão: rondas, duração de cada ronda e descanso, em segundos. */
  rondas: number;
  rondaSeg: number;
  descansoSeg: number;
}

export const MODALIDADES_COMBATE: ModalidadeInfo[] = [
  { id: 'muaythai', nome: 'Muay Thai', rondas: 5, rondaSeg: 180, descansoSeg: 60 },
  { id: 'bjj', nome: 'BJJ', rondas: 5, rondaSeg: 360, descansoSeg: 60 },
  { id: 'boxe', nome: 'Boxe', rondas: 6, rondaSeg: 180, descansoSeg: 60 },
  { id: 'kickboxing', nome: 'Kickboxing', rondas: 5, rondaSeg: 180, descansoSeg: 60 },
  { id: 'outra', nome: 'Outra', rondas: 3, rondaSeg: 300, descansoSeg: 60 },
];

export const modalidadeCombate = (m: ModalidadeCombate): ModalidadeInfo =>
  MODALIDADES_COMBATE.find((x) => x.id === m) ?? MODALIDADES_COMBATE[MODALIDADES_COMBATE.length - 1];

const TROCA: ModalidadeCombate[] = ['muaythai', 'boxe', 'kickboxing', 'outra'];

export interface TipoInfo {
  id: TipoCombate;
  nome: string;
  /** Modalidades onde faz sentido; o tipo aparece só nessas. */
  modalidades: ModalidadeCombate[];
}

export const TIPOS_COMBATE: TipoInfo[] = [
  { id: 'aula', nome: 'Aula completa', modalidades: ['muaythai', 'bjj', 'boxe', 'kickboxing', 'outra'] },
  { id: 'tecnica', nome: 'Técnica', modalidades: ['muaythai', 'bjj', 'boxe', 'kickboxing', 'outra'] },
  { id: 'drilling', nome: 'Drilling', modalidades: ['bjj', 'outra'] },
  { id: 'posicional', nome: 'Posicional', modalidades: ['bjj', 'outra'] },
  { id: 'rolo', nome: 'Rolo', modalidades: ['bjj', 'outra'] },
  { id: 'sombra', nome: 'Sombra', modalidades: TROCA },
  { id: 'saco', nome: 'Saco', modalidades: TROCA },
  { id: 'manoplas', nome: 'Manoplas e paos', modalidades: TROCA },
  { id: 'clinch', nome: 'Clinch', modalidades: ['muaythai', 'outra'] },
  { id: 'sparring', nome: 'Sparring', modalidades: TROCA },
  { id: 'condicionamento', nome: 'Condicionamento', modalidades: ['muaythai', 'bjj', 'boxe', 'kickboxing', 'outra'] },
  { id: 'competicao', nome: 'Competição', modalidades: ['muaythai', 'bjj', 'boxe', 'kickboxing', 'outra'] },
];

export const tiposDe = (m: ModalidadeCombate) => TIPOS_COMBATE.filter((t) => t.modalidades.includes(m));
export const nomeTipo = (t: TipoCombate) => TIPOS_COMBATE.find((x) => x.id === t)?.nome ?? t;
/** O tipo, se existir na modalidade; senão "Aula completa". */
export const tipoValido = (m: ModalidadeCombate, t: TipoCombate): TipoCombate => (tiposDe(m).some((x) => x.id === t) ? t : 'aula');

/** "Muay Thai, Sparring". */
export const tituloCombate = (c: Pick<Combate, 'modalidade' | 'tipo'>) => `${modalidadeCombate(c.modalidade).nome}, ${nomeTipo(c.tipo)}`;

// ── Temporizador de rondas ───────────────────────────────────────────────

export interface ConfigRondas {
  rondas: number;
  rondaSeg: number;
  descansoSeg: number;
}

/** O temporizador é um Bloco de Intervalos sem exercícios: usa o mesmo relógio que o Tabata. */
export const planoRelogio = (c: ConfigRondas): BlocoCronometrado => ({
  id: 'temporizador',
  formato: 'intervalos',
  itens: [],
  rondas: Math.max(1, c.rondas),
  trabalhoSeg: Math.max(1, c.rondaSeg),
  descansoSeg: Math.max(0, c.descansoSeg),
});

/** Duração total prevista, do primeiro ao último segundo (sem descanso no fim). */
export const duracaoPrevistaSeg = (c: ConfigRondas) => Math.max(1, c.rondas) * c.rondaSeg + Math.max(0, c.rondas - 1) * c.descansoSeg;

/** Segundos de aviso antes do fim de cada ronda (como a batida dos temporizadores de ginásio). */
export const AVISO_SEG = 10;

/** Som a tocar ao passar de `antes` para `depois`: os do relógio, mais o aviso a 10 s do fim da ronda. */
export function sinalCombate(antes: EstadoRelogio, depois: EstadoRelogio, rondaSeg: number): 'curto' | 'longo' | 'fim' | 'aviso' | null {
  const s = sinal(antes, depois);
  if (s) return s;
  if (rondaSeg > 2 * AVISO_SEG && depois.fase === 'trabalho' && antes.fase === 'trabalho' && antes.mostrador > AVISO_SEG && depois.mostrador <= AVISO_SEG) return 'aviso';
  return null;
}

/** Rondas completas ao fim de `t` ms de relógio (uma ronda conta quando acaba o tempo de trabalho). */
export function rondasFeitas(c: ConfigRondas, t: number): number {
  if (t <= 0) return 0;
  const ciclo = (c.rondaSeg + c.descansoSeg) * 1000;
  const completas = Math.floor(t / ciclo);
  const dentro = t - completas * ciclo;
  return Math.min(c.rondas, completas + (dentro >= c.rondaSeg * 1000 ? 1 : 0));
}

/** Estado do temporizador de um Bloco de combate (ou do temporizador solto) a partir do resultado. */
export function estadoTemporizador(r: Pick<BlocoNaSessao, 'inicio' | 'fim' | 'pausadoEm' | 'pausaMs'>, c: ConfigRondas, agora: number) {
  const t = decorrido(r as BlocoNaSessao, agora);
  return { t, estado: relogio(planoRelogio(c), r.fim != null ? null : t) };
}

/** Fecha o temporizador: rondas completas e duração real, descontando pausas. */
export function fecharTemporizador(r: Pick<BlocoNaSessao, 'inicio' | 'fim' | 'pausadoEm' | 'pausaMs'>, c: ConfigRondas, agora: number, porTempo = false) {
  const total = duracaoPrevistaSeg(c) * 1000;
  const inicio = r.inicio ?? agora;
  const fim = porTempo ? inicio + (r.pausaMs ?? 0) + total : (r.pausadoEm ?? agora);
  const t = Math.max(0, Math.min(total, fim - inicio - (r.pausaMs ?? 0)));
  return { fim, rondas: porTempo ? c.rondas : rondasFeitas(c, t), duracaoSeg: Math.round(t / 1000) };
}

/** "5 × 3:00 / 1:00". */
export const fmtRondas = (c: ConfigRondas) => `${c.rondas} × ${fmtDuracao(c.rondaSeg)}${c.descansoSeg ? ` / ${fmtDuracao(c.descansoSeg)}` : ''}`;

/** Resumo do Bloco de combate para a Rotina: "Muay Thai, Saco: 5 × 3:00 / 1:00". */
export const resumoBlocoCombate = (b: BlocoCombate) => fmtRondas(b);

/** Sessão de combate a gravar a partir de um Bloco de combate feito numa Sessão. */
export function combateDoBloco(r: BlocoNaSessao, b: BlocoCombate, id: string, agora: number): Combate {
  const duracaoSeg = r.duracaoSeg ?? 0;
  return {
    id,
    modalidade: b.modalidade,
    tipo: b.tipo,
    data: r.inicio ?? agora - duracaoSeg * 1000,
    duracaoSeg,
    rondas: r.rondas,
    rondaSeg: b.rondaSeg,
    descansoSeg: b.descansoSeg,
    drills: b.drills?.length ? [...b.drills] : undefined,
    rpe: r.rpe,
    notas: r.notas?.trim() || undefined,
  };
}

// ── Registo e progresso ──────────────────────────────────────────────────

/** Problemas que impedem guardar; vazio = pode guardar. */
export function problemasCombate(c: Partial<Combate>): string[] {
  const p: string[] = [];
  if (!(c.duracaoSeg && c.duracaoSeg > 0)) p.push('Indica a duração.');
  if (c.duracaoSeg && c.duracaoSeg > 12 * 3600) p.push('A duração não pode passar de 12 horas.');
  if (c.rondas != null && (c.rondas < 0 || c.rondas > 100)) p.push('As rondas devem estar entre 0 e 100.');
  return p;
}

export interface SemanaCombate {
  /** Segunda-feira às 00:00, em ms. */
  inicio: number;
  duracaoSeg: number;
  rondas: number;
  sessoes: number;
}

/** Totais das últimas `n` semanas (segunda a domingo), da mais antiga para a atual. */
export function totaisSemanaisCombate(lista: Combate[], n = 12, agora = new Date(), modalidade?: ModalidadeCombate): SemanaCombate[] {
  const atual = inicioDaSemana(agora);
  const semanas: SemanaCombate[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(atual);
    d.setDate(d.getDate() - 7 * i);
    semanas.push({ inicio: d.getTime(), duracaoSeg: 0, rondas: 0, sessoes: 0 });
  }
  const fim = new Date(atual);
  fim.setDate(fim.getDate() + 7);
  for (const c of lista) {
    if (modalidade && c.modalidade !== modalidade) continue;
    if (c.data < semanas[0].inicio || c.data >= fim.getTime()) continue;
    let k = semanas.length - 1;
    while (k > 0 && c.data < semanas[k].inicio) k--;
    semanas[k].duracaoSeg += c.duracaoSeg;
    semanas[k].rondas += c.rondas ?? 0;
    semanas[k].sessoes += 1;
  }
  return semanas;
}

/** Tempo por tipo de sessão desde `desde`, do maior para o menor. */
export function tempoPorTipo(lista: Combate[], desde: number, modalidade?: ModalidadeCombate) {
  const m = new Map<TipoCombate, { tipo: TipoCombate; duracaoSeg: number; sessoes: number }>();
  for (const c of lista) {
    if (c.data < desde || (modalidade && c.modalidade !== modalidade)) continue;
    const x = m.get(c.tipo) ?? { tipo: c.tipo, duracaoSeg: 0, sessoes: 0 };
    x.duracaoSeg += c.duracaoSeg;
    x.sessoes += 1;
    m.set(c.tipo, x);
  }
  return [...m.values()].sort((a, b) => b.duracaoSeg - a.duracaoSeg);
}

/** Drills treinados desde `desde`, do mais frequente para o menos, com a última vez. */
export function drillsMaisTreinados(lista: Combate[], desde: number, modalidade?: ModalidadeCombate) {
  const m = new Map<string, { drillId: string; vezes: number; ultima: number }>();
  for (const c of lista) {
    if (c.data < desde || (modalidade && c.modalidade !== modalidade)) continue;
    for (const id of new Set(c.drills ?? [])) {
      const x = m.get(id) ?? { drillId: id, vezes: 0, ultima: 0 };
      x.vezes += 1;
      x.ultima = Math.max(x.ultima, c.data);
      m.set(id, x);
    }
  }
  return [...m.values()].sort((a, b) => b.vezes - a.vezes || b.ultima - a.ultima);
}

export const nomeDoDrill = (drills: Drill[], id: string) => drills.find((d) => d.id === id)?.nome ?? 'Drill apagado';
