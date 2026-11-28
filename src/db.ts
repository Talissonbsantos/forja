import Dexie, { type EntityTable } from 'dexie';
import { EXERCICIOS_BASE } from './biblioteca';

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

/** Bloco de Séries. Com mais de um Exercício é um superset. */
export interface Bloco {
  id: string;
  formato: 'series';
  exercicios: ExercicioNaRotina[];
}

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
}

export interface Sessao {
  id: string;
  nome: string;
  rotinaId?: string;
  inicio: number;
  fim?: number;
  exercicios: ExercicioNaSessao[];
}

export interface Definicoes {
  id: 'definicoes';
  temporizador: boolean;
  descansoPadraoSeg: number;
  /** Salto mínimo de carga por equipamento, em kg. */
  saltos: Record<string, number>;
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

  constructor(nome = 'forja') {
    super(nome);
    this.version(1).stores({
      exercicios: 'id, nome, musculo',
      rotinas: 'id, nome',
      sessoes: 'id, inicio, fim',
      definicoes: 'id',
    });
    this.on('populate', (tx) => {
      tx.table('exercicios').bulkAdd(EXERCICIOS_BASE);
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
