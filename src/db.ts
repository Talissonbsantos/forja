import Dexie, { type EntityTable } from 'dexie';
import { EXERCICIOS_BASE } from './biblioteca';
import { DRILLS_BASE } from './drills';

// Vocabulário: ver GLOSSARY.md (Programa, Rotina, Bloco, Sessão, Série, Exercício).

export type TipoSerie = 'aquecimento' | 'normal' | 'drop' | 'falha';

export interface Exercicio {
  id: string;
  nome: string;
  musculo: string;
  equipamento: string;
  padrao: string;
  personalizado?: boolean;
}

/** Série alvo dentro de uma Rotina. */
export interface SerieAlvo {
  tipo: TipoSerie;
  repsMin: number;
  repsMax: number;
  rpeAlvo?: number;
}

export interface ExercicioNaRotina {
  exercicioId: string;
  series: SerieAlvo[];
  descansoSeg: number;
}

/** Parte de uma Rotina: o dia de treino vai do aquecimento ao final (ex.: cardio, retorno à calma). */
export type Parte = 'aquecimento' | 'principal' | 'final';

/** Bloco de Séries. Com mais de um Exercício é um superset. */
export interface BlocoSeries {
  id: string;
  formato: 'series';
  parte?: Parte;
  exercicios: ExercicioNaRotina[];
}

/** Formatos de Bloco com relógio (circuitos, CrossFit, Hyrox). */
export type FormatoCronometrado = 'circuito' | 'amrap' | 'emom' | 'fortime' | 'intervalos';
export type FormatoBloco = 'series' | FormatoCronometrado | 'lista' | 'cardio' | 'combate';

/** Unidade da quantidade de um Exercício num Bloco cronometrado. */
export type Unidade = 'reps' | 'm' | 'cal' | 's';

/** Exercício dentro de um Bloco cronometrado, com a quantidade a fazer em cada ronda. */
export interface ItemBloco {
  exercicioId: string;
  quantidade: number;
  unidade: Unidade;
  kg?: number;
}

/**
 * Bloco com relógio. O significado dos campos depende do formato:
 * - circuito: `rondas` com `descansoSeg` entre rondas; cronómetro a subir.
 * - amrap: o máximo de rondas em `duracaoSeg`.
 * - emom: `rondas` intervalos de `intervaloSeg` (60 s = a cada minuto).
 * - fortime: `rondas` o mais depressa possível, com limite opcional `duracaoSeg`.
 * - intervalos: `rondas` de `trabalhoSeg` seguidos de `descansoSeg` (ex.: Tabata 20/10 × 8).
 */
export interface BlocoCronometrado {
  id: string;
  formato: FormatoCronometrado;
  parte?: Parte;
  nome?: string;
  itens: ItemBloco[];
  rondas: number;
  duracaoSeg?: number;
  intervaloSeg?: number;
  trabalhoSeg?: number;
  descansoSeg?: number;
  /** EMOM e Intervalos: quantas vezes se repete o Bloco inteiro (ex.: 5 Tabatas seguidos). */
  series?: number;
  /** EMOM e Intervalos: descanso entre essas repetições, em segundos. */
  descansoSeriesSeg?: number;
  /** EMOM e Intervalos: um exercício por ronda, pela ordem da lista (ronda 1 o primeiro, ronda 2 o segundo…). */
  alternar?: boolean;
  /** Bloco de prova Hyrox: cada item é um troço (corrida ou estação) com tempo parcial. */
  hyrox?: DivisaoHyrox;
}

export type DivisaoHyrox = 'open-m' | 'open-f' | 'pro-m' | 'pro-f';

/** Lista de exercícios a marcar como feitos, com tempo ou reps (mobilidade, aquecimento articular, alongamentos). */
export interface BlocoLista {
  id: string;
  formato: 'lista';
  parte?: Parte;
  nome?: string;
  itens: ItemBloco[];
}

/** Atividade de cardio planeada dentro do dia; o que se faz fica também no registo de cardio. */
export interface BlocoCardio {
  id: string;
  formato: 'cardio';
  parte?: Parte;
  tipo: TipoCardio;
  duracaoSeg?: number;
  distanciaM?: number;
  notas?: string;
}

/** Rondas de arte marcial dentro do dia, com temporizador; o que se faz fica também no registo de combate. */
export interface BlocoCombate {
  id: string;
  formato: 'combate';
  parte?: Parte;
  modalidade: ModalidadeCombate;
  tipo: TipoCombate;
  rondas: number;
  rondaSeg: number;
  descansoSeg: number;
  /** Drills a trabalhar (ids da biblioteca). */
  drills?: string[];
  notas?: string;
}

/** Blocos que na Sessão têm resultado próprio (todos menos os de Séries). */
export type PlanoBloco = BlocoCronometrado | BlocoLista | BlocoCardio | BlocoCombate;

export type Bloco = BlocoSeries | PlanoBloco;

export interface Rotina {
  id: string;
  nome: string;
  blocos: Bloco[];
  criadaEm: number;
}

/** Série realizada numa Sessão. */
export interface Serie {
  tipo: TipoSerie;
  kg: number;
  reps: number;
  rpe?: number;
  feitaEm: number;
}

export interface ExercicioNaSessao {
  exercicioId: string;
  alvo?: SerieAlvo[];
  descansoSeg: number;
  series: Serie[];
  parte?: Parte;
}

/** Resultado de um Bloco cronometrado numa Sessão. */
export interface BlocoNaSessao {
  /** Cópia do Bloco da Rotina (ou criado na Sessão), para o resultado não mudar se a Rotina mudar. */
  plano: PlanoBloco;
  /** Quantos Exercícios de Séries da Sessão vêm antes deste Bloco (ordem da Rotina). */
  depoisDe: number;
  /** Momento em que o relógio arrancou (já sem a contagem de preparação). */
  inicio?: number;
  pausadoEm?: number;
  pausaMs?: number;
  fim?: number;
  /** Tempo final em segundos (circuito e For Time). */
  tempoSeg?: number;
  /** Rondas completas. */
  rondas?: number;
  /** Repetições feitas além das rondas completas (AMRAP, For Time fora de tempo). */
  repsExtra?: number;
  /** Tempos parciais em ms desde o início: um por troço feito (For Time) ou por ronda (circuito). */
  parciais?: number[];
  /** For Time: false se acabou o tempo limite antes de terminar. */
  terminado?: boolean;
  rpe?: number;
  notas?: string;
  /** Lista: que itens já foram feitos. */
  feitos?: boolean[];
  /** Cardio: o que se fez e a Atividade de cardio criada a partir disso. */
  duracaoSeg?: number;
  distanciaM?: number;
  cardioId?: string;
  /** Combate: a Sessão de combate criada a partir deste Bloco. */
  combateId?: string;
}

export interface Sessao {
  id: string;
  nome: string;
  rotinaId?: string;
  /** Dia do Programa a que esta Sessão corresponde (semana e dia contados a partir de 0). */
  programa?: DiaDoPrograma;
  inicio: number;
  fim?: number;
  exercicios: ExercicioNaSessao[];
  blocos?: BlocoNaSessao[];
}

/** Modalidades de Atividade de cardio (ver src/cardio.ts para unidades e ritmo). */
export type TipoCardio = 'corrida' | 'caminhada' | 'bicicleta' | 'remo' | 'natacao' | 'eliptica' | 'skierg' | 'escadas' | 'corda' | 'outro';

/** Atividade de cardio registada à mão (sem Apple Health, por ser PWA). */
export interface Cardio {
  id: string;
  tipo: TipoCardio;
  /** Quando começou. */
  data: number;
  duracaoSeg: number;
  /** Distância em metros; o ritmo calcula-se a partir dela e da duração. */
  distanciaM?: number;
  /** Frequência cardíaca média em bpm. */
  fcMedia?: number;
  rpe?: number;
  notas?: string;
}

// ── Artes marciais (passo 5) ─────────────────────────────────────────────

export type ModalidadeCombate = 'muaythai' | 'bjj' | 'boxe' | 'kickboxing' | 'outra';

/** Tipo de sessão de combate (ver src/combate.ts para nomes e modalidades de cada um). */
export type TipoCombate =
  | 'tecnica'
  | 'drilling'
  | 'sombra'
  | 'saco'
  | 'manoplas'
  | 'clinch'
  | 'sparring'
  | 'posicional'
  | 'rolo'
  | 'condicionamento'
  | 'aula'
  | 'competicao';

/** Técnica ou exercício específico de uma modalidade de combate (sem vídeos). */
export interface Drill {
  id: string;
  nome: string;
  modalidade: ModalidadeCombate;
  categoria: string;
  personalizado?: boolean;
}

/** Sessão de combate: treino de Muay Thai, BJJ, boxe… Fica fora das Sessões de força, como o cardio. */
export interface Combate {
  id: string;
  modalidade: ModalidadeCombate;
  tipo: TipoCombate;
  /** Quando começou. */
  data: number;
  duracaoSeg: number;
  /** Rondas feitas (opcional numa aula sem rondas). */
  rondas?: number;
  rondaSeg?: number;
  descansoSeg?: number;
  drills?: string[];
  rpe?: number;
  notas?: string;
}

// ── Programas e periodização (passo 6) ───────────────────────────────────

/** Objetivo de um Programa (ver GLOSSARY.md). */
export type Objetivo = 'hipertrofia' | 'forca' | 'potencia' | 'powerbuilding' | 'hyrox';
export type NivelTreino = 'iniciante' | 'intermedio' | 'avancado';
/** Fase de uma semana do Programa. */
export type Fase = 'base' | 'acumulacao' | 'intensificacao' | 'realizacao' | 'pico' | 'deload';

/**
 * Semana (microciclo) de um Programa. Os ajustes aplicam-se às Séries alvo das Rotinas ao começar a Sessão:
 * cada Exercício fica com round(séries × fatorSeries) + seriesDelta Séries efetivas (mínimo 1),
 * a gama de repetições desloca-se repsDelta e o RPE alvo muda rpeDelta (entre 5 e 10).
 */
export interface SemanaPrograma {
  fase: Fase;
  seriesDelta: number;
  fatorSeries?: number;
  repsDelta: number;
  rpeDelta: number;
}

/** Sessão de um Programa: semana, dia de treino e turno (0 = 1.ª Sessão do dia, 1 = 2.ª, ex.: à noite). */
export interface DiaDoPrograma {
  id: string;
  semana: number;
  dia: number;
  turno?: number;
}

/** Divisão do Programa: como os músculos se repartem pelos dias da semana. */
export type Divisao = 'corpo-inteiro' | 'superior-inferior' | 'ppl' | 'por-musculo' | 'personalizada';

/** Dia de treino do Programa: uma ou mais Sessões (ex.: força de manhã e luta à noite). */
export interface DiaPrograma {
  rotinas: string[];
}

/** Programa (mesociclo): Rotinas por ordem, repetidas em cada semana, com ajustes semana a semana. */
export interface Programa {
  id: string;
  nome: string;
  objetivo: Objetivo;
  nivel: NivelTreino;
  divisao: Divisao;
  /** Dias de treino de cada semana, pela ordem em que se fazem. */
  dias: DiaPrograma[];
  semanas: SemanaPrograma[];
  criadoEm: number;
  /** Quando foi começado; só um Programa está ativo de cada vez. */
  iniciadoEm?: number;
  terminadoEm?: number;
  /** Dias saltados (semana e dia), para o Programa avançar sem Sessão. */
  saltados: { semana: number; dia: number; turno: number }[];
  modeloId?: string;
  notas?: string;
}

/** Época (macrociclo): vários Programas seguidos rumo a um objetivo e, se houver, a uma data. */
export interface Epoca {
  id: string;
  nome: string;
  objetivo?: string;
  /** Data alvo (ex.: dia da prova), meia-noite local em ms. */
  dataAlvo?: number;
  /** Data de início planeada; sem ela conta-se para trás a partir da data alvo. */
  inicio?: number;
  programas: string[];
  criadaEm: number;
}

/** Perfil do atleta: filtra os Programas-modelo. */
export interface PerfilAtleta {
  diasPorSemana: number;
  minutosPorSessao: number;
  /** Equipamento disponível; vazio = ginásio completo. */
  equipamento: string[];
}

export interface Definicoes {
  id: 'definicoes';
  temporizador: boolean;
  descansoPadraoSeg: number;
  /** Salto mínimo de carga por equipamento, em kg. */
  saltos: Record<string, number>;
  perfil?: PerfilAtleta;
  /** Faixa de Séries efetivas semanais por músculo (Helms: ~10 a 20 para hipertrofia). */
  gamaSemanal?: { min: number; max: number };
}

export const DEFINICOES_PADRAO: Definicoes = {
  id: 'definicoes',
  temporizador: true,
  descansoPadraoSeg: 120,
  saltos: { Barra: 2.5, 'Barra EZ': 2.5, Smith: 2.5, 'Trap bar': 2.5, Halteres: 2, Máquina: 5, Polia: 2.5, Kettlebell: 4, 'Peso corporal': 2.5, Banda: 1 },
};

export class ForjaDB extends Dexie {
  exercicios!: EntityTable<Exercicio, 'id'>;
  rotinas!: EntityTable<Rotina, 'id'>;
  sessoes!: EntityTable<Sessao, 'id'>;
  definicoes!: EntityTable<Definicoes, 'id'>;
  cardio!: EntityTable<Cardio, 'id'>;
  combate!: EntityTable<Combate, 'id'>;
  drills!: EntityTable<Drill, 'id'>;
  programas!: EntityTable<Programa, 'id'>;
  epocas!: EntityTable<Epoca, 'id'>;

  constructor(nome = 'forja') {
    super(nome);
    this.version(1).stores({
      exercicios: 'id, nome, musculo',
      rotinas: 'id, nome',
      sessoes: 'id, inicio, fim',
      definicoes: 'id',
    });
    // Passo 3: exercícios de cardio e Hyrox novos na biblioteca base.
    this.version(2).upgrade(async (tx) => {
      const tabela = tx.table('exercicios');
      const existentes = new Set(await tabela.toCollection().primaryKeys());
      await tabela.bulkAdd(EXERCICIOS_BASE.filter((e) => !existentes.has(e.id)));
    });
    // Passo 4: registo de cardio.
    this.version(3).stores({ cardio: 'id, data, tipo' });
    // Passo 3b: exercícios de mobilidade novos na biblioteca base.
    this.version(4).upgrade(async (tx) => {
      const tabela = tx.table('exercicios');
      const existentes = new Set(await tabela.toCollection().primaryKeys());
      await tabela.bulkAdd(EXERCICIOS_BASE.filter((e) => !existentes.has(e.id)));
    });
    // Passo 5: artes marciais (Sessões de combate e biblioteca de Drills).
    this.version(5)
      .stores({ combate: 'id, data, modalidade', drills: 'id, nome, modalidade' })
      .upgrade((tx) => tx.table('drills').bulkAdd(DRILLS_BASE));
    // Passo 6: Programas (mesociclos) e Épocas (macrociclos).
    this.version(6).stores({ programas: 'id, criadoEm', epocas: 'id, criadaEm' });
    this.on('populate', (tx) => {
      tx.table('exercicios').bulkAdd(EXERCICIOS_BASE);
      tx.table('drills').bulkAdd(DRILLS_BASE);
      tx.table('definicoes').add(DEFINICOES_PADRAO);
    });
  }
}

export const db = new ForjaDB();

export const novoId = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** Pede ao Safari para não apagar os dados quando faltar espaço. */
export async function pedirArmazenamentoPersistente() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    /* sem suporte: a cópia de segurança é a proteção */
  }
}
