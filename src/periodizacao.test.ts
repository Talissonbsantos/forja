import { describe, expect, it } from 'vitest';
import type { Programa, Rotina, SerieAlvo, Sessao } from './db';
import { EXERCICIOS_BASE, slug } from './biblioteca';
import {
  ajustarRotina,
  ajustarSeries,
  descreverSemana,
  inserirDeload,
  minutosEstimados,
  progressoPrograma,
  proximaSessao,
  semanaDeload,
  semanasModelo,
  sugerirDeload,
  volumePlaneado,
} from './periodizacao';
import { criarPrograma, datasDaEpoca, DIVISOES, divisaoRecomendada, escolherExercicio, EPOCAS_MODELO, totalSemanas } from './modelos';

const alvo = (n: number, repsMin = 8, repsMax = 12, rpeAlvo = 8): SerieAlvo[] =>
  Array.from({ length: n }, () => ({ tipo: 'normal', repsMin, repsMax, rpeAlvo }));

describe('semanasModelo (Helms)', () => {
  it('iniciante: semanas iguais, sem Deload planeado em Programas curtos', () => {
    const s = semanasModelo('hipertrofia', 'iniciante', 6);
    expect(s).toHaveLength(6);
    expect(s.every((w) => w.fase === 'base' && !w.seriesDelta && !w.rpeDelta)).toBe(true);
  });
  it('iniciante com Pico acaba em taper', () => {
    expect(semanasModelo('forca', 'iniciante', 6, true).at(-1)!.fase).toBe('pico');
  });
  it('intermédio: RPE sobe ao longo do bloco e acaba em Deload', () => {
    const s = semanasModelo('hipertrofia', 'intermedio', 4);
    expect(s.map((w) => w.fase)).toEqual(['acumulacao', 'acumulacao', 'intensificacao', 'deload']);
    expect(s.map((w) => w.rpeDelta)).toEqual([-1, 0, 1, -2]);
  });
  it('Deload a cada 4 a 6 semanas', () => {
    for (const nivel of ['intermedio', 'avancado'] as const) {
      for (const n of [4, 6, 8, 10, 12]) {
        const s = semanasModelo('forca', nivel, n);
        expect(s).toHaveLength(n);
        expect(s.at(-1)!.fase).toBe('deload');
        let desde = 0;
        for (const w of s) {
          desde++;
          if (w.fase === 'deload') {
            expect(desde).toBeGreaterThanOrEqual(3);
            expect(desde).toBeLessThanOrEqual(7);
            desde = 0;
          }
        }
      }
    }
  });
  it('avançado de força: acumulação, intensificação, realização e Deload', () => {
    const s = semanasModelo('forca', 'avancado', 6);
    expect(s.map((w) => w.fase)).toEqual(['acumulacao', 'acumulacao', 'acumulacao', 'intensificacao', 'realizacao', 'deload']);
    expect(s[0].repsDelta).toBeGreaterThan(0);
    expect(s[3].repsDelta).toBeLessThan(0);
  });
  it('potência nunca sobe o RPE acima do das Rotinas', () => {
    for (const nivel of ['intermedio', 'avancado'] as const) expect(semanasModelo('potencia', nivel, 8).every((w) => w.rpeDelta <= 0)).toBe(true);
  });
  it('descreve a semana em português', () => {
    expect(descreverSemana(semanaDeload())).toBe('Metade das séries, RPE −2');
    expect(descreverSemana({ fase: 'acumulacao', seriesDelta: 1, repsDelta: 2, rpeDelta: -1 })).toBe('+1 série por exercício, reps +2, RPE −1');
  });
});

describe('ajustarSeries', () => {
  it('Deload: metade das séries e RPE −2, aquecimentos intactos', () => {
    const s = ajustarSeries([{ tipo: 'aquecimento', repsMin: 10, repsMax: 10 }, ...alvo(4)], semanaDeload());
    expect(s.filter((x) => x.tipo === 'aquecimento')).toHaveLength(1);
    const ef = s.filter((x) => x.tipo !== 'aquecimento');
    expect(ef).toHaveLength(2);
    expect(ef[0].rpeAlvo).toBe(6);
  });
  it('acrescenta séries e desloca reps, com limites', () => {
    const s = ajustarSeries(alvo(3, 3, 5, 9.5), { fase: 'realizacao', seriesDelta: 1, repsDelta: -4, rpeDelta: 1 });
    expect(s).toHaveLength(4);
    expect(s[0]).toMatchObject({ repsMin: 1, repsMax: 1, rpeAlvo: 10 });
  });
  it('nunca fica sem séries', () => {
    expect(ajustarSeries(alvo(1), { fase: 'realizacao', seriesDelta: -2, repsDelta: 0, rpeDelta: 0 })).toHaveLength(1);
  });
  it('Deload encolhe circuitos mas não a prova Hyrox', () => {
    const r: Rotina = { id: 'r', nome: 'C', criadaEm: 0, blocos: [
      { id: 'b', formato: 'circuito', itens: [], rondas: 4, descansoSeg: 60 },
      { id: 'h', formato: 'fortime', itens: [], rondas: 1, hyrox: 'open-m' },
    ] };
    const a = ajustarRotina(r, semanaDeload());
    expect(a.blocos[0]).toMatchObject({ rondas: 2 });
    expect(a.blocos[1]).toMatchObject({ rondas: 1 });
    expect(r.blocos[0]).toMatchObject({ rondas: 4 });
  });
});

const programaSimples = (): Programa => ({
  id: 'p', nome: 'P', objetivo: 'hipertrofia', nivel: 'intermedio', divisao: 'personalizada',
  dias: [{ rotinas: ['a', 'combate'] }, { rotinas: ['b'] }],
  semanas: semanasModelo('hipertrofia', 'intermedio', 4), criadoEm: 0, saltados: [],
});
const sessao = (semana: number, dia: number, turno = 0, fim = true): Sessao => ({
  id: `${semana}${dia}${turno}`, nome: 'x', inicio: 1, fim: fim ? 2 : undefined, exercicios: [], programa: { id: 'p', semana, dia, turno },
});

describe('avanço do Programa', () => {
  it('avança em sequência, com várias Sessões por dia', () => {
    const p = programaSimples();
    expect(proximaSessao(p, [])).toEqual({ semana: 0, dia: 0, turno: 0 });
    expect(proximaSessao(p, [sessao(0, 0)])).toEqual({ semana: 0, dia: 0, turno: 1 });
    expect(proximaSessao(p, [sessao(0, 0), sessao(0, 0, 1)])).toEqual({ semana: 0, dia: 1, turno: 0 });
  });
  it('um dia falhado continua pendente; Sessões por terminar não contam', () => {
    const p = programaSimples();
    expect(proximaSessao(p, [sessao(0, 0, 1), sessao(0, 0, 0, false)])).toEqual({ semana: 0, dia: 0, turno: 0 });
  });
  it('saltar dias e acabar', () => {
    const p = { ...programaSimples(), semanas: [semanaDeload()], saltados: [{ semana: 0, dia: 0, turno: 0 }, { semana: 0, dia: 0, turno: 1 }] };
    expect(proximaSessao(p, [])).toEqual({ semana: 0, dia: 1, turno: 0 });
    expect(proximaSessao(p, [sessao(0, 1)])).toBeNull();
    expect(progressoPrograma(p, [sessao(0, 1)])).toEqual({ feitas: 3, total: 3 });
  });
  it('inserir Deload a seguir à semana atual', () => {
    const p = inserirDeload(programaSimples(), 0);
    expect(p.semanas).toHaveLength(5);
    expect(p.semanas[1].fase).toBe('deload');
  });
});

describe('Programas-modelo', () => {
  const nomes = new Set(EXERCICIOS_BASE.map((e) => e.id));
  it('todos os exercícios das divisões existem na biblioteca', () => {
    for (const d of Object.values(DIVISOES)) for (const r of d.rotinas) for (const [, alt] of r.vagas) {
      expect(alt.some((n) => nomes.has(slug(n))), `${r.nome}: ${alt.join(' / ')}`).toBe(true);
    }
  });
  it('escolhe a alternativa pelo equipamento', () => {
    expect(escolherExercicio(['Supino com barra', 'Supino com halteres', 'Flexões'], ['Halteres'], EXERCICIOS_BASE)?.nome).toBe('Supino com halteres');
    expect(escolherExercicio(['Supino com barra', 'Flexões'], ['Halteres'], EXERCICIOS_BASE)?.nome).toBe('Flexões');
    expect(escolherExercicio(['Supino com barra', 'Flexões'], [], EXERCICIOS_BASE)?.nome).toBe('Supino com barra');
  });
  it('divisão recomendada pelos dias', () => {
    expect(divisaoRecomendada(3)).toBe('corpo-inteiro');
    expect(divisaoRecomendada(4)).toBe('superior-inferior');
    expect(divisaoRecomendada(6)).toBe('ppl');
  });
  it('hipertrofia Superior/Inferior 4 dias fica dentro de 10–20 séries semanais nos músculos grandes', () => {
    const { programa, rotinas } = criarPrograma({ objetivo: 'hipertrofia', nivel: 'intermedio', divisao: 'superior-inferior', diasPorSemana: 4, semanas: 6 }, EXERCICIOS_BASE);
    expect(rotinas).toHaveLength(4);
    expect(programa.dias.map((d) => d.rotinas.length)).toEqual([1, 1, 1, 1]);
    const vol = new Map(volumePlaneado(programa, 2, rotinas, EXERCICIOS_BASE).map((v) => [v.musculo, v.series]));
    for (const m of ['Peito', 'Costas', 'Quadríceps', 'Posteriores']) {
      expect(vol.get(m), m).toBeGreaterThanOrEqual(8);
      expect(vol.get(m), m).toBeLessThanOrEqual(20);
    }
  });
  it('PPL com 6 dias reutiliza as Rotinas A e B e com 3 dias só as A', () => {
    const seis = criarPrograma({ objetivo: 'hipertrofia', nivel: 'avancado', divisao: 'ppl', diasPorSemana: 6, semanas: 6 }, EXERCICIOS_BASE);
    expect(seis.rotinas).toHaveLength(6);
    const tres = criarPrograma({ objetivo: 'forca', nivel: 'iniciante', divisao: 'ppl', diasPorSemana: 3, semanas: 6 }, EXERCICIOS_BASE);
    expect(tres.rotinas.map((r) => r.nome)).toEqual(['Push A', 'Pull A', 'Legs A']);
    const sup = tres.rotinas[0].blocos[0];
    expect(sup.formato === 'series' && sup.exercicios[0].series[0]).toMatchObject({ repsMin: 3, repsMax: 5, rpeAlvo: 8 });
  });
  it('Hyrox junta uma 2.ª Sessão de condicionamento a cada dia', () => {
    const { programa, rotinas } = criarPrograma({ objetivo: 'hyrox', nivel: 'intermedio', divisao: 'corpo-inteiro', diasPorSemana: 3, semanas: 6 }, EXERCICIOS_BASE);
    expect(programa.dias.every((d) => d.rotinas.length === 2)).toBe(true);
    expect(rotinas.map((r) => r.nome)).toContain('Circuito Hyrox');
  });
  it('potência começa cada dia com um explosivo', () => {
    const { rotinas } = criarPrograma({ objetivo: 'potencia', nivel: 'intermedio', divisao: 'corpo-inteiro', diasPorSemana: 3, semanas: 6 }, EXERCICIOS_BASE);
    const primeiro = rotinas[0].blocos[0];
    expect(primeiro.formato === 'series' && primeiro.exercicios[0].exercicioId).toBe('power-clean');
  });
  it('estimativa de minutos razoável', () => {
    const { rotinas } = criarPrograma({ objetivo: 'hipertrofia', nivel: 'intermedio', divisao: 'superior-inferior', diasPorSemana: 4, semanas: 6 }, EXERCICIOS_BASE);
    for (const r of rotinas) {
      expect(minutosEstimados(r)).toBeGreaterThanOrEqual(40);
      expect(minutosEstimados(r)).toBeLessThanOrEqual(90);
    }
  });
});

describe('Épocas', () => {
  it('as datas acabam na data alvo', () => {
    const alvo = new Date(2027, 5, 20).getTime();
    const datas = datasDaEpoca([{ semanas: Array(4) }, { semanas: Array(6) }], { dataAlvo: alvo });
    expect(datas[1].fim).toBe(alvo);
    expect(datas[1].inicio - datas[0].inicio).toBe(4 * 7 * 86400_000);
  });
  it('modelos com 10 a 18 semanas', () => {
    for (const e of EPOCAS_MODELO) {
      expect(totalSemanas(e.fases)).toBeGreaterThanOrEqual(10);
      expect(totalSemanas(e.fases)).toBeLessThanOrEqual(18);
    }
  });
});

describe('sugerirDeload', () => {
  it('sugere com 2 exercícios estagnados', () => {
    const r: Rotina = { id: 'a', nome: 'A', criadaEm: 0, blocos: [{ id: 'b', formato: 'series', exercicios: [
      { exercicioId: 'x', descansoSeg: 60, series: alvo(3) }, { exercicioId: 'y', descansoSeg: 60, series: alvo(3) },
    ] }] };
    const p: Programa = { ...programaSimples(), dias: [{ rotinas: ['a'] }], semanas: semanasModelo('hipertrofia', 'intermedio', 8) };
    const kgs = [100, 100, 100, 100];
    const sess: Sessao[] = kgs.map((kg, i) => ({ id: `s${i}`, nome: 'A', inicio: i, fim: i + 1, exercicios: ['x', 'y'].map((id) => ({ exercicioId: id, descansoSeg: 60, series: [{ tipo: 'normal', kg, reps: 8, feitaEm: i }] })) }));
    expect(sugerirDeload(p, [r], sess)?.exercicios).toEqual(['x', 'y']);
  });
});
