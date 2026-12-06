import { db, type Cardio, type Combate, type Definicoes, type Drill, type Epoca, type Exercicio, type Programa, type Rotina, type Sessao } from './db';
import { fmtDuracao, modalidade, ritmo } from './cardio';
import { modalidadeCombate, nomeDoDrill, nomeTipo } from './combate';
import { DRILLS_BASE } from './drills';

export interface Copia {
  app: 'forja';
  /** 2 acrescenta o cardio; 3 o combate e os Drills; 4 os Programas e as Épocas. As cópias antigas continuam a abrir. */
  versao: 4;
  exportadaEm: string;
  exercicios: Exercicio[];
  rotinas: Rotina[];
  sessoes: Sessao[];
  definicoes: Definicoes[];
  cardio: Cardio[];
  combate: Combate[];
  drills: Drill[];
  programas: Programa[];
  epocas: Epoca[];
}

export async function criarCopia(base = db): Promise<Copia> {
  return {
    app: 'forja',
    versao: 4,
    exportadaEm: new Date().toISOString(),
    exercicios: await base.exercicios.toArray(),
    rotinas: await base.rotinas.toArray(),
    sessoes: await base.sessoes.toArray(),
    definicoes: await base.definicoes.toArray(),
    cardio: await base.cardio.toArray(),
    combate: await base.combate.toArray(),
    drills: await base.drills.toArray(),
    programas: await base.programas.toArray(),
    epocas: await base.epocas.toArray(),
  };
}

export function validarCopia(dados: unknown): Copia {
  const c = dados as Omit<Partial<Copia>, 'versao'> & { versao?: number };
  if (!c || c.app !== 'forja') throw new Error('Este ficheiro não é uma cópia de segurança da Forja.');
  if (c.versao !== 1 && c.versao !== 2 && c.versao !== 3 && c.versao !== 4) throw new Error(`Versão ${String(c.versao)} da cópia não suportada.`);
  const chaves: (keyof Copia)[] = ['exercicios', 'rotinas', 'sessoes', 'definicoes'];
  if (c.versao >= 2) chaves.push('cardio');
  if (c.versao >= 3) chaves.push('combate', 'drills');
  if (c.versao >= 4) chaves.push('programas', 'epocas');
  for (const k of chaves) {
    if (!Array.isArray(c[k])) throw new Error(`A cópia está incompleta: falta "${k}".`);
  }
  // Cópias anteriores aos Drills ficam com a biblioteca base, para não a perder ao importar.
  return { ...c, versao: 4, cardio: c.cardio ?? [], combate: c.combate ?? [], drills: c.drills ?? DRILLS_BASE, programas: c.programas ?? [], epocas: c.epocas ?? [] } as Copia;
}

/** Substitui todos os dados pelos da cópia, numa só transação. */
export async function restaurarCopia(c: Copia, base = db) {
  await base.transaction('rw', [base.exercicios, base.rotinas, base.sessoes, base.definicoes, base.cardio, base.combate, base.drills, base.programas, base.epocas], async () => {
    await Promise.all([base.exercicios.clear(), base.rotinas.clear(), base.sessoes.clear(), base.definicoes.clear(), base.cardio.clear(), base.combate.clear(), base.drills.clear(), base.programas.clear(), base.epocas.clear()]);
    await base.exercicios.bulkAdd(c.exercicios);
    await base.rotinas.bulkAdd(c.rotinas);
    await base.sessoes.bulkAdd(c.sessoes);
    await base.definicoes.bulkAdd(c.definicoes);
    await base.cardio.bulkAdd(c.cardio);
    await base.combate.bulkAdd(c.combate);
    await base.drills.bulkAdd(c.drills);
    await base.programas.bulkAdd(c.programas);
    await base.epocas.bulkAdd(c.epocas);
  });
}

const csvCampo = (v: string | number | undefined) => {
  const s = v == null ? '' : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Uma linha por Série, para abrir numa folha de cálculo. */
export function seriesEmCsv(c: Copia) {
  const nomes = new Map(c.exercicios.map((e) => [e.id, e.nome]));
  const linhas = [['data', 'sessao', 'exercicio', 'tipo', 'kg', 'reps', 'rpe']];
  for (const s of [...c.sessoes].sort((a, b) => a.inicio - b.inicio)) {
    for (const e of s.exercicios) {
      for (const x of e.series) {
        linhas.push([
          new Date(x.feitaEm).toISOString(),
          s.nome,
          nomes.get(e.exercicioId) ?? e.exercicioId,
          x.tipo,
          String(x.kg),
          String(x.reps),
          x.rpe == null ? '' : String(x.rpe),
        ]);
      }
    }
  }
  return linhas.map((l) => l.map(csvCampo).join(',')).join('\n');
}

/** Uma linha por Atividade de cardio. Distância sempre em km, duração em segundos e em h:mm:ss. */
export function cardioEmCsv(c: Copia) {
  const linhas = [['data', 'modalidade', 'duracao_seg', 'duracao', 'distancia_km', 'ritmo', 'fc_media', 'rpe', 'notas']];
  for (const a of [...c.cardio].sort((x, y) => x.data - y.data)) {
    linhas.push([
      new Date(a.data).toISOString(),
      modalidade(a.tipo).nome,
      String(a.duracaoSeg),
      fmtDuracao(a.duracaoSeg),
      a.distanciaM == null ? '' : String(Math.round(a.distanciaM) / 1000),
      ritmo(a)?.texto ?? '',
      a.fcMedia == null ? '' : String(a.fcMedia),
      a.rpe == null ? '' : String(a.rpe),
      a.notas ?? '',
    ]);
  }
  return linhas.map((l) => l.map(csvCampo).join(',')).join('\n');
}

/** Uma linha por Sessão de combate. Duração em segundos e em h:mm:ss; Drills separados por " | ". */
export function combateEmCsv(c: Copia) {
  const linhas = [['data', 'modalidade', 'tipo', 'duracao_seg', 'duracao', 'rondas', 'ronda_seg', 'descanso_seg', 'drills', 'rpe', 'notas']];
  for (const a of [...c.combate].sort((x, y) => x.data - y.data)) {
    linhas.push([
      new Date(a.data).toISOString(),
      modalidadeCombate(a.modalidade).nome,
      nomeTipo(a.tipo),
      String(a.duracaoSeg),
      fmtDuracao(a.duracaoSeg),
      a.rondas == null ? '' : String(a.rondas),
      a.rondaSeg == null ? '' : String(a.rondaSeg),
      a.descansoSeg == null ? '' : String(a.descansoSeg),
      (a.drills ?? []).map((id) => nomeDoDrill(c.drills, id)).join(' | '),
      a.rpe == null ? '' : String(a.rpe),
      a.notas ?? '',
    ]);
  }
  return linhas.map((l) => l.map(csvCampo).join(',')).join('\n');
}

export function descarregar(nome: string, conteudo: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
