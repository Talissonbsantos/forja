import { db, type Definicoes, type Exercicio, type Rotina, type Sessao } from './db';

export interface Copia {
  app: 'forja';
  versao: 1;
  exportadaEm: string;
  exercicios: Exercicio[];
  rotinas: Rotina[];
  sessoes: Sessao[];
  definicoes: Definicoes[];
}

export async function criarCopia(base = db): Promise<Copia> {
  return {
    app: 'forja',
    versao: 1,
    exportadaEm: new Date().toISOString(),
    exercicios: await base.exercicios.toArray(),
    rotinas: await base.rotinas.toArray(),
    sessoes: await base.sessoes.toArray(),
    definicoes: await base.definicoes.toArray(),
  };
}

export function validarCopia(dados: unknown): Copia {
  const c = dados as Partial<Copia>;
  if (!c || c.app !== 'forja') throw new Error('Este ficheiro não é uma cópia de segurança da Forja.');
  if (c.versao !== 1) throw new Error(`Versão ${String(c.versao)} da cópia não suportada.`);
  for (const k of ['exercicios', 'rotinas', 'sessoes', 'definicoes'] as const) {
    if (!Array.isArray(c[k])) throw new Error(`A cópia está incompleta: falta "${k}".`);
  }
  return c as Copia;
}

/** Substitui todos os dados pelos da cópia, numa só transação. */
export async function restaurarCopia(c: Copia, base = db) {
  await base.transaction('rw', [base.exercicios, base.rotinas, base.sessoes, base.definicoes], async () => {
    await Promise.all([base.exercicios.clear(), base.rotinas.clear(), base.sessoes.clear(), base.definicoes.clear()]);
    await base.exercicios.bulkAdd(c.exercicios);
    await base.rotinas.bulkAdd(c.rotinas);
    await base.sessoes.bulkAdd(c.sessoes);
    await base.definicoes.bulkAdd(c.definicoes);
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

export function descarregar(nome: string, conteudo: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
