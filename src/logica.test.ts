import { describe, expect, it } from 'vitest';
import { ForjaDB, type BlocoSeries, type Rotina, type Sessao } from './db';
import { EXERCICIOS_BASE } from './biblioteca';
import { corTempera, fmtKg, proposta, rotinaDeSessao, sessaoDeRotina, ultimaVez, volumeSessao } from './logica';
import { criarCopia, restaurarCopia, seriesEmCsv, validarCopia } from './backup';

const sessao = (id: string, inicio: number, kg: number, fim = true): Sessao => ({
  id,
  nome: 'Push A',
  inicio,
  fim: fim ? inicio + 3600_000 : undefined,
  exercicios: [
    {
      exercicioId: 'supino-com-barra',
      descansoSeg: 120,
      series: [
        { tipo: 'aquecimento', kg: 40, reps: 10, feitaEm: inicio },
        { tipo: 'normal', kg, reps: 8, rpe: 8, feitaEm: inicio },
      ],
    },
  ],
});

describe('biblioteca', () => {
  it('tem cerca de 150 exercícios com ids únicos', () => {
    expect(EXERCICIOS_BASE.length).toBeGreaterThanOrEqual(140);
    expect(new Set(EXERCICIOS_BASE.map((e) => e.id)).size).toBe(EXERCICIOS_BASE.length);
  });
});

describe('cores de têmpera', () => {
  it('mapeia o RPE para palha, bronze, púrpura e azul', () => {
    expect(corTempera(6)?.nome).toBe('palha');
    expect(corTempera(7)?.nome).toBe('bronze');
    expect(corTempera(8)?.nome).toBe('púrpura');
    expect(corTempera(8.5)?.nome).toBe('púrpura');
    expect(corTempera(9)?.nome).toBe('azul');
    expect(corTempera(undefined)).toBeNull();
  });
});

describe('formatação', () => {
  it('usa vírgula decimal', () => {
    expect(fmtKg(82.5)).toBe('82,5');
    expect(fmtKg(80)).toBe('80');
    expect(fmtKg(1.25)).toBe('1,25');
  });
});

describe('última vez', () => {
  it('devolve a Sessão terminada mais recente com o Exercício, ignorando a atual', () => {
    const lista = [sessao('a', 1000, 80), sessao('b', 2000, 82.5), sessao('c', 3000, 85, false)];
    expect(ultimaVez(lista, 'supino-com-barra', 'c')?.series[1].kg).toBe(82.5);
    expect(ultimaVez(lista, 'agachamento-com-barra')).toBeNull();
  });

  it('propõe a primeira Série efetiva da última vez', () => {
    const anterior = ultimaVez([sessao('a', 1000, 80)], 'supino-com-barra');
    expect(proposta({ exercicioId: 'supino-com-barra', descansoSeg: 90, series: [] }, anterior)).toEqual({ kg: 80, reps: 8 });
  });
});

describe('Rotina e Sessão', () => {
  it('cria uma Sessão a partir de uma Rotina e volta a uma Rotina', () => {
    const r: Rotina = {
      id: 'r',
      nome: 'Push A',
      criadaEm: 0,
      blocos: [{ id: 'b', formato: 'series', exercicios: [{ exercicioId: 'supino-com-barra', descansoSeg: 120, series: [{ tipo: 'normal', repsMin: 6, repsMax: 8, rpeAlvo: 8 }] }] }],
    };
    const s = sessaoDeRotina(r);
    expect(s.rotinaId).toBe('r');
    expect(s.exercicios[0].alvo?.[0].repsMax).toBe(8);

    const feita = sessao('x', 0, 100);
    const nova = rotinaDeSessao(feita, 'Nova');
    expect((nova.blocos[0] as BlocoSeries).exercicios[0].series).toHaveLength(2);
    expect((nova.blocos[0] as BlocoSeries).exercicios[0].series[1]).toMatchObject({ repsMin: 8, rpeAlvo: 8 });
  });

  it('não conta aquecimentos no volume', () => {
    expect(volumeSessao(sessao('a', 0, 100))).toBe(800);
  });
});

describe('cópia de segurança', () => {
  it('exporta, valida e restaura todos os dados', async () => {
    const origem = new ForjaDB('teste-origem');
    await origem.open();
    await origem.sessoes.add(sessao('a', 1000, 80));
    const copia = JSON.parse(JSON.stringify(await criarCopia(origem)));
    expect(validarCopia(copia).sessoes).toHaveLength(1);

    const destino = new ForjaDB('teste-destino');
    await destino.open();
    await restaurarCopia(copia, destino);
    expect(await destino.sessoes.count()).toBe(1);
    expect(await destino.exercicios.count()).toBe(EXERCICIOS_BASE.length);
    expect(seriesEmCsv(copia).split('\n')).toHaveLength(3);
  });

  it('recusa ficheiros que não são da Forja', () => {
    expect(() => validarCopia({ app: 'outra' })).toThrow('não é uma cópia de segurança da Forja');
  });
});
