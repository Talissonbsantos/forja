import { describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { ForjaDB, type BlocoCombate, type BlocoNaSessao, type Combate } from './db';
import {
  combateDoBloco,
  drillsMaisTreinados,
  duracaoPrevistaSeg,
  estadoTemporizador,
  fecharTemporizador,
  fmtRondas,
  problemasCombate,
  rondasFeitas,
  sinalCombate,
  tempoPorTipo,
  tiposDe,
  tipoValido,
  totaisSemanaisCombate,
} from './combate';
import { nomeDoBloco, resumoPlano, PREPARACAO_SEG, relogio, type EstadoRelogio } from './circuitos';
import { combateEmCsv, criarCopia, restaurarCopia, validarCopia } from './backup';
import { DRILLS_BASE } from './drills';

const cfg = { rondas: 3, rondaSeg: 180, descansoSeg: 60 };
const s = (seg: number) => seg * 1000;
const c = (p: Partial<Combate>): Combate => ({ id: 'x', modalidade: 'muaythai', tipo: 'saco', data: 0, duracaoSeg: 3600, ...p });

describe('temporizador de rondas', () => {
  it('duração total sem descanso no fim', () => {
    expect(duracaoPrevistaSeg(cfg)).toBe(3 * 180 + 2 * 60);
    expect(fmtRondas(cfg)).toBe('3 × 3:00 / 1:00');
  });

  it('conta uma ronda quando acaba o tempo de trabalho', () => {
    expect(rondasFeitas(cfg, s(179))).toBe(0);
    expect(rondasFeitas(cfg, s(180))).toBe(1);
    expect(rondasFeitas(cfg, s(239))).toBe(1);
    expect(rondasFeitas(cfg, s(420))).toBe(2);
    expect(rondasFeitas(cfg, s(10_000))).toBe(3);
  });

  it('mostra ronda e descanso, com preparação antes de começar', () => {
    const inicio = 1_000_000;
    const r = { inicio: inicio + s(PREPARACAO_SEG), pausaMs: 0 };
    expect(estadoTemporizador(r, cfg, inicio).estado).toMatchObject({ fase: 'preparar', mostrador: PREPARACAO_SEG });
    expect(estadoTemporizador(r, cfg, inicio + s(PREPARACAO_SEG + 30)).estado).toMatchObject({ fase: 'trabalho', ronda: 1, mostrador: 150 });
    expect(estadoTemporizador(r, cfg, inicio + s(PREPARACAO_SEG + 200)).estado).toMatchObject({ fase: 'descanso', ronda: 1, mostrador: 40 });
    expect(estadoTemporizador(r, cfg, inicio + s(PREPARACAO_SEG + 250)).estado).toMatchObject({ fase: 'trabalho', ronda: 2 });
    expect(estadoTemporizador(r, cfg, inicio + s(PREPARACAO_SEG + 700)).estado.fase).toBe('fim');
  });

  it('desconta pausas ao fechar e limita ao total previsto', () => {
    const r = { inicio: 0, pausaMs: s(30) };
    expect(fecharTemporizador(r, cfg, s(250))).toMatchObject({ rondas: 1, duracaoSeg: 220 });
    expect(fecharTemporizador({ inicio: 0, pausaMs: 0, pausadoEm: s(100) }, cfg, s(500))).toMatchObject({ rondas: 0, duracaoSeg: 100 });
    expect(fecharTemporizador({ inicio: 0, pausaMs: s(10) }, cfg, s(99_999), true)).toEqual({ fim: s(10) + s(660), rondas: 3, duracaoSeg: 660 });
  });

  it('avisa a 10 s do fim de cada ronda, além dos bips do relógio', () => {
    const plano = { id: 't', formato: 'intervalos' as const, itens: [], rondas: 3, trabalhoSeg: 180, descansoSeg: 60 };
    const em = (seg: number): EstadoRelogio => relogio(plano, s(seg));
    expect(sinalCombate(em(169.5), em(170.2), 180)).toBe('aviso');
    expect(sinalCombate(em(100), em(101), 180)).toBeNull();
    expect(sinalCombate(em(179.9), em(180.1), 180)).toBe('longo');
    // Rondas curtas não têm aviso.
    const curto = { ...plano, trabalhoSeg: 15 };
    expect(sinalCombate(relogio(curto, s(4.5)), relogio(curto, s(5.2)), 15)).toBeNull();
  });
});

describe('tipos de sessão', () => {
  it('cada modalidade tem os seus tipos', () => {
    expect(tiposDe('bjj').map((t) => t.id)).toContain('rolo');
    expect(tiposDe('bjj').map((t) => t.id)).not.toContain('saco');
    expect(tiposDe('boxe').map((t) => t.id)).toContain('sparring');
    expect(tiposDe('boxe').map((t) => t.id)).not.toContain('clinch');
    expect(tiposDe('muaythai').map((t) => t.id)).toContain('clinch');
  });
  it('um tipo que não existe na modalidade passa a aula completa', () => {
    expect(tipoValido('bjj', 'saco')).toBe('aula');
    expect(tipoValido('bjj', 'rolo')).toBe('rolo');
  });
  it('valida duração e rondas', () => {
    expect(problemasCombate(c({ duracaoSeg: 0 }))).toEqual(['Indica a duração.']);
    expect(problemasCombate(c({ rondas: 200 }))).toHaveLength(1);
    expect(problemasCombate(c({}))).toEqual([]);
  });
});

describe('progresso de combate', () => {
  const agora = new Date(2026, 11, 6, 20); // domingo
  const segunda = new Date(2026, 11, 1, 19).getTime();
  const lista = [
    c({ id: 'a', data: segunda, duracaoSeg: 3600, rondas: 5, tipo: 'saco', drills: ['muaythai-teep-pontape-frontal'] }),
    c({ id: 'b', data: segunda + 86400000, duracaoSeg: 1800, rondas: 3, tipo: 'sparring', drills: ['muaythai-teep-pontape-frontal', 'muaythai-joelhadas-no-clinch'] }),
    c({ id: 'c', modalidade: 'bjj', tipo: 'rolo', data: segunda - 3 * 86400000, duracaoSeg: 5400, rondas: 6 }),
  ];

  it('totais por semana, incluindo semanas vazias', () => {
    const semanas = totaisSemanaisCombate(lista, 4, agora);
    expect(semanas).toHaveLength(4);
    expect(semanas[3]).toMatchObject({ sessoes: 2, duracaoSeg: 5400, rondas: 8 });
    expect(semanas[2]).toMatchObject({ sessoes: 1, rondas: 6 });
    expect(semanas[0].sessoes).toBe(0);
    expect(totaisSemanaisCombate(lista, 4, agora, 'bjj')[3].sessoes).toBe(0);
  });

  it('tempo por tipo e Drills mais treinados', () => {
    expect(tempoPorTipo(lista, 0).map((x) => x.tipo)).toEqual(['rolo', 'saco', 'sparring']);
    expect(tempoPorTipo(lista, 0, 'muaythai')).toHaveLength(2);
    const d = drillsMaisTreinados(lista, 0);
    expect(d[0]).toMatchObject({ drillId: 'muaythai-teep-pontape-frontal', vezes: 2 });
    expect(d).toHaveLength(2);
  });
});

describe('Bloco de combate na Rotina e na Sessão', () => {
  const bloco: BlocoCombate = { id: 'k', formato: 'combate', modalidade: 'boxe', tipo: 'manoplas', rondas: 4, rondaSeg: 120, descansoSeg: 30, drills: ['boxe-jab'] };

  it('nome e resumo do Bloco', () => {
    expect(nomeDoBloco(bloco)).toBe('Boxe, Manoplas e paos');
    expect(resumoPlano(bloco)).toBe('4 × 2:00 / 0:30');
  });

  it('cria a Sessão de combate a partir do resultado', () => {
    const r: BlocoNaSessao = { plano: bloco, depoisDe: 0, inicio: 5000, fim: 600_000, rondas: 3, duracaoSeg: 420, rpe: 8, notas: ' bom ' };
    expect(combateDoBloco(r, bloco, 'id1', 0)).toEqual({
      id: 'id1', modalidade: 'boxe', tipo: 'manoplas', data: 5000, duracaoSeg: 420, rondas: 3, rondaSeg: 120, descansoSeg: 30, drills: ['boxe-jab'], rpe: 8, notas: 'bom',
    });
  });
});

describe('biblioteca de Drills', () => {
  it('ids únicos e as três modalidades principais', () => {
    expect(new Set(DRILLS_BASE.map((d) => d.id)).size).toBe(DRILLS_BASE.length);
    for (const m of ['muaythai', 'bjj', 'boxe'] as const) expect(DRILLS_BASE.filter((d) => d.modalidade === m).length).toBeGreaterThanOrEqual(10);
  });

  it('uma base nova já traz os Drills', async () => {
    const base = new ForjaDB(`teste-drills-${Math.random()}`);
    expect(await base.drills.count()).toBe(DRILLS_BASE.length);
  });

  it('quem atualiza a app recebe os Drills sem perder dados', async () => {
    const nome = `teste-migracao-${Math.random()}`;
    const velha = new Dexie(nome);
    velha.version(4).stores({ exercicios: 'id, nome, musculo', rotinas: 'id, nome', sessoes: 'id, inicio, fim', definicoes: 'id', cardio: 'id, data, tipo' });
    await velha.table('cardio').add({ id: 'k', tipo: 'corrida', data: 0, duracaoSeg: 60 });
    velha.close();
    const nova = new ForjaDB(nome);
    expect(await nova.drills.count()).toBe(DRILLS_BASE.length);
    expect(await nova.cardio.count()).toBe(1);
    expect(await nova.combate.count()).toBe(0);
  });
});

describe('cópia de segurança e CSV do combate', () => {
  it('inclui combate e Drills na cópia JSON e restaura-os', async () => {
    const base = new ForjaDB(`teste-combate-${Math.random()}`);
    await base.combate.add(c({ id: 'k', drills: ['boxe-jab'] }));
    await base.drills.add({ id: 'p-1', nome: 'Meu drill', modalidade: 'boxe', categoria: 'Os meus drills', personalizado: true });
    const copia = await criarCopia(base);
    expect(copia.versao).toBe(4);

    const outra = new ForjaDB(`teste-combate-${Math.random()}`);
    await outra.combate.add(c({ id: 'velho' }));
    await restaurarCopia(validarCopia(JSON.parse(JSON.stringify(copia))), outra);
    expect((await outra.combate.toArray()).map((x) => x.id)).toEqual(['k']);
    expect(await outra.drills.get('p-1')).toMatchObject({ nome: 'Meu drill' });
  });

  it('cópias antigas abrem sem combate e mantêm a biblioteca base de Drills', () => {
    const v2 = { app: 'forja', versao: 2, exportadaEm: '', exercicios: [], rotinas: [], sessoes: [], definicoes: [], cardio: [] };
    const v = validarCopia(v2);
    expect(v.combate).toEqual([]);
    expect(v.drills).toHaveLength(DRILLS_BASE.length);
    expect(() => validarCopia({ ...v2, versao: 3 })).toThrow(/combate/);
  });

  it('CSV com uma linha por sessão e os nomes dos Drills', () => {
    const copia = validarCopia({
      app: 'forja', versao: 2, exportadaEm: '', exercicios: [], rotinas: [], sessoes: [], definicoes: [], cardio: [],
    });
    copia.combate = [c({ data: Date.UTC(2026, 11, 6, 19), duracaoSeg: 3900, rondas: 5, rondaSeg: 180, descansoSeg: 60, drills: ['muaythai-teep-pontape-frontal', 'boxe-jab'], rpe: 8, notas: 'Saco, "pesado"' })];
    const [cab, linha] = combateEmCsv(copia).split('\n');
    expect(cab).toBe('data,modalidade,tipo,duracao_seg,duracao,rondas,ronda_seg,descanso_seg,drills,rpe,notas');
    expect(linha).toBe('2026-12-06T19:00:00.000Z,Muay Thai,Saco,3900,1:05:00,5,180,60,Teep (pontapé frontal) | Jab,8,"Saco, ""pesado"""');
  });
});
