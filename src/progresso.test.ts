import { describe, expect, it } from 'vitest';
import type { Serie, SerieAlvo, Sessao } from './db';
import { cargaPara, e1rm, estagnacao, historicoExercicio, inicioDaSemana, recordesAtuais, recordesDaSessao, seriesPorMusculo, sugerirProgressao } from './progresso';

const S = (kg: number, reps: number, rpe?: number, tipo: Serie['tipo'] = 'normal'): Serie => ({ tipo, kg, reps, rpe, feitaEm: 0 });
const sessao = (id: string, inicio: number, series: Serie[], exercicioId = 'supino-com-barra'): Sessao => ({
  id, nome: 'Push A', inicio, fim: inicio + 3600_000,
  exercicios: [{ exercicioId, descansoSeg: 120, series }],
});
const DIA = 86400_000;
const alvo: SerieAlvo = { tipo: 'normal', repsMin: 6, repsMax: 8, rpeAlvo: 8 };

describe('1RM estimada (Epley)', () => {
  it('calcula só até 10 reps', () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 10)).toBeCloseTo(133.33, 1);
    expect(e1rm(100, 11)).toBeNull();
    expect(e1rm(0, 5)).toBeNull();
  });
  it('carga para reps e RPE é o inverso', () => {
    expect(cargaPara(133.33, 10, 10)).toBeCloseTo(100, 0);
    expect(cargaPara(120, 8, 8)).toBeCloseTo(120 / (1 + 10 / 30), 5);
  });
});

describe('histórico e recordes', () => {
  const ss = [
    sessao('a', 0, [S(40, 10, undefined, 'aquecimento'), S(80, 8), S(80, 8)]),
    sessao('b', DIA, [S(85, 6), S(85, 6)]),
    sessao('c', 2 * DIA, [S(90, 3), S(60, 15)]),
  ];
  it('ignora aquecimentos e Séries acima de 10 reps na 1RM', () => {
    const h = historicoExercicio(ss, 'supino-com-barra');
    expect(h.map((p) => p.cargaMax)).toEqual([80, 85, 90]);
    expect(h[0].volume).toBe(1280);
    expect(h[2].e1rm).toBeCloseTo(99, 5);
  });
  it('recordes atuais de carga, 1RM e volume', () => {
    const r = recordesAtuais(historicoExercicio(ss, 'supino-com-barra'), 'supino-com-barra');
    expect(r.find((x) => x.tipo === 'carga')?.sessaoId).toBe('c');
    expect(r.find((x) => x.tipo === 'volume')?.sessaoId).toBe('a');
    expect(r.find((x) => x.tipo === 'e1rm')?.sessaoId).toBe('b');
  });
  it('recordes batidos numa Sessão; a primeira vez não conta', () => {
    expect(recordesDaSessao(ss[0], ss)).toEqual([]);
    const r = recordesDaSessao(ss[1], ss);
    expect(r.map((x) => x.tipo)).toEqual(['carga', 'e1rm']);
    expect(r[0].anterior).toBe(80);
  });
});

describe('Séries por músculo', () => {
  it('conta Séries efetivas da semana', () => {
    const seg = inicioDaSemana(new Date(2026, 11, 9));
    const ex = [{ id: 'supino-com-barra', nome: 'Supino', musculo: 'Peito', equipamento: 'Barra', padrao: '' }];
    const r = seriesPorMusculo([sessao('a', seg.getTime() + DIA, [S(40, 10, undefined, 'aquecimento'), S(80, 8), S(80, 8)])], ex, seg);
    expect(r).toEqual([{ musculo: 'Peito', series: 2 }]);
  });
});

describe('sugestão de progressão (Helms)', () => {
  const base = { alvo, feitasHoje: [] as Serie[], historico: [], salto: 2.5 };
  it('sobe a carga quando chegou ao topo da gama dentro do RPE alvo', () => {
    const s = sugerirProgressao({ ...base, ultimaVez: [S(80, 8, 8), S(80, 8, 8)] })!;
    expect(s.direcao).toBe('subir');
    expect(s.reps).toBe(6);
    expect(s.kg).toBeGreaterThanOrEqual(82.5);
  });
  it('sem RPE faz dupla progressão de um salto', () => {
    const s = sugerirProgressao({ ...base, ultimaVez: [S(80, 8), S(80, 8)] })!;
    expect(s).toMatchObject({ direcao: 'subir', kg: 82.5, reps: 6 });
    const m = sugerirProgressao({ ...base, ultimaVez: [S(80, 7), S(80, 6)] })!;
    expect(m).toMatchObject({ direcao: 'manter', kg: 80, reps: 7 });
  });
  it('sobe quando o RPE ficou 1 ponto ou mais abaixo do alvo', () => {
    const s = sugerirProgressao({ ...base, ultimaVez: [S(80, 6, 6.5)] })!;
    expect(s.direcao).toBe('subir');
    expect(s.kg).toBeGreaterThan(80);
  });
  it('desce quando passou o RPE alvo ou ficou abaixo das reps mínimas', () => {
    expect(sugerirProgressao({ ...base, ultimaVez: [S(80, 6, 9.5)] })).toMatchObject({ direcao: 'descer' });
    const d = sugerirProgressao({ ...base, ultimaVez: [S(80, 4)] })!;
    expect(d).toMatchObject({ direcao: 'descer', kg: 77.5, reps: 6 });
  });
  it('mantém a carga quando está dentro do alvo', () => {
    expect(sugerirProgressao({ ...base, ultimaVez: [S(80, 7, 8)] })).toMatchObject({ direcao: 'manter', kg: 80, reps: 8 });
  });
  it('ajusta durante a Sessão quando a Série falha o RPE alvo', () => {
    const s = sugerirProgressao({ ...base, ultimaVez: null, feitasHoje: [S(80, 8, 9.5)] })!;
    expect(s.direcao).toBe('descer');
    expect(s.kg).toBeLessThanOrEqual(77.5);
    expect(sugerirProgressao({ ...base, ultimaVez: null, feitasHoje: [S(80, 8, 8.5)] })).toBeNull();
  });
  it('não sugere sem referência nem para aquecimentos', () => {
    expect(sugerirProgressao({ ...base, ultimaVez: null })).toBeNull();
    expect(sugerirProgressao({ ...base, alvo: { ...alvo, tipo: 'aquecimento' }, ultimaVez: [S(80, 8)] })).toBeNull();
  });
  it('propõe Deload após 3 Sessões sem progresso', () => {
    const h = [100, 104, 103, 102, 101].map((v, i) => ({ sessaoId: String(i), data: i, e1rm: v, cargaMax: 0, volume: 0, series: 1 }));
    expect(estagnacao(h)).toMatch(/Deload/);
    expect(estagnacao(h.slice(0, 3))).toBeUndefined();
  });
});
