import { describe, expect, it } from 'vitest';
import { ForjaDB, type Cardio } from './db';
import {
  deDataLocal,
  distanciaParaCampo,
  fmtDistancia,
  fmtDuracao,
  historicoRitmo,
  lerDistancia,
  paraDataLocal,
  problemas,
  recordesCardio,
  ritmo,
  totaisSemanais,
} from './cardio';
import { cardioEmCsv, criarCopia, restaurarCopia, validarCopia } from './backup';

const c = (p: Partial<Cardio>): Cardio => ({ id: 'x', tipo: 'corrida', data: 0, duracaoSeg: 1800, ...p });

describe('ritmo', () => {
  it('corrida em min/km', () => {
    expect(ritmo(c({ duracaoSeg: 1600, distanciaM: 5000 }))?.texto).toBe('5:20 /km');
  });
  it('remo em /500 m e natação em /100 m', () => {
    expect(ritmo(c({ tipo: 'remo', duracaoSeg: 450, distanciaM: 2000 }))?.texto).toBe('1:53 /500 m');
    expect(ritmo(c({ tipo: 'natacao', duracaoSeg: 1500, distanciaM: 1500 }))?.texto).toBe('1:40 /100 m');
  });
  it('bicicleta em km/h, onde mais alto é melhor', () => {
    const r = ritmo(c({ tipo: 'bicicleta', duracaoSeg: 3600, distanciaM: 24500 }));
    expect(r?.texto).toBe('24,5 km/h');
    expect(r?.menorMelhor).toBe(false);
  });
  it('sem distância, sem duração ou modalidade sem distância não tem ritmo', () => {
    expect(ritmo(c({}))).toBeNull();
    expect(ritmo(c({ duracaoSeg: 0, distanciaM: 5000 }))).toBeNull();
    expect(ritmo(c({ tipo: 'corda', distanciaM: 1000 }))).toBeNull();
  });
});

describe('distância e duração', () => {
  it('lê km com vírgula e metros conforme a modalidade', () => {
    expect(lerDistancia('5,25', 'corrida')).toBe(5250);
    expect(lerDistancia('2000', 'remo')).toBe(2000);
    expect(lerDistancia('', 'corrida')).toBeUndefined();
    expect(lerDistancia('5 km', 'corrida')).toBeNull();
  });
  it('formata e volta ao campo', () => {
    expect(fmtDistancia(5250, 'corrida')).toBe('5,25 km');
    expect(fmtDistancia(1500, 'natacao')).toBe('1500 m');
    expect(distanciaParaCampo(5250, 'corrida')).toBe('5,25');
    expect(fmtDuracao(3930)).toBe('1:05:30');
    expect(fmtDuracao(2700)).toBe('45:00');
  });
  it('data local de ida e volta', () => {
    const t = new Date(2026, 11, 6, 8, 30).getTime();
    expect(paraDataLocal(t)).toBe('2026-12-06T08:30');
    expect(deDataLocal('2026-12-06T08:30')).toBe(t);
  });
});

describe('validação', () => {
  it('exige duração e FC plausível', () => {
    expect(problemas(c({ duracaoSeg: 0 }))).toContain('Indica a duração.');
    expect(problemas(c({ fcMedia: 300 }))).toHaveLength(1);
    expect(problemas(c({ distanciaM: 5000, fcMedia: 150, rpe: 7 }))).toEqual([]);
  });
});

describe('totais semanais', () => {
  const agora = new Date(2026, 11, 6, 12); // domingo
  const seg = new Date(2026, 10, 30).getTime(); // segunda desta semana
  const lista = [
    c({ id: 'a', data: seg + 3600_000, distanciaM: 5000, duracaoSeg: 1500 }),
    c({ id: 'b', data: seg + 4 * 86400_000, distanciaM: 10000, duracaoSeg: 3000 }),
    c({ id: 'c', data: seg - 86400_000, distanciaM: 8000, duracaoSeg: 2400 }), // domingo anterior
    c({ id: 'd', tipo: 'bicicleta', data: seg + 86400_000, distanciaM: 30000, duracaoSeg: 3600 }),
    c({ id: 'e', data: seg - 20 * 7 * 86400_000, distanciaM: 5000 }), // fora das 12 semanas
  ];
  it('soma por semana de segunda a domingo, com semanas vazias', () => {
    const s = totaisSemanais(lista, 12, agora);
    expect(s).toHaveLength(12);
    expect(s[11]).toMatchObject({ inicio: seg, distanciaM: 45000, duracaoSeg: 8100, atividades: 3 });
    expect(s[10]).toMatchObject({ distanciaM: 8000, atividades: 1 });
    expect(s[0].atividades).toBe(0);
  });
  it('filtra por modalidade', () => {
    expect(totaisSemanais(lista, 12, agora, 'corrida')[11].distanciaM).toBe(15000);
  });
});

describe('histórico de ritmo e recordes', () => {
  const lista = [
    c({ id: 'a', data: 3, distanciaM: 5000, duracaoSeg: 1500 }), // 5:00
    c({ id: 'b', data: 1, distanciaM: 10000, duracaoSeg: 3300 }), // 5:30
    c({ id: 'c', data: 2, duracaoSeg: 4000 }), // sem distância
    c({ id: 'd', tipo: 'remo', data: 4, distanciaM: 2000, duracaoSeg: 480 }),
  ];
  it('ordena do mais antigo e ignora atividades sem distância', () => {
    expect(historicoRitmo(lista, 'corrida').map((p) => p.valor)).toEqual([330, 300]);
  });
  it('melhor ritmo, maior distância e mais longa', () => {
    const r = recordesCardio(lista, 'corrida');
    expect(r.melhorRitmo?.id).toBe('a');
    expect(r.maiorDistancia?.id).toBe('b');
    expect(r.maisLonga?.id).toBe('c');
  });
  it('na bicicleta o melhor é a maior velocidade', () => {
    const b = [c({ id: 'l', tipo: 'bicicleta', distanciaM: 20000, duracaoSeg: 3600 }), c({ id: 'r', tipo: 'bicicleta', distanciaM: 30000, duracaoSeg: 3600 })];
    expect(recordesCardio(b, 'bicicleta').melhorRitmo?.id).toBe('r');
  });
});

describe('cópia de segurança e CSV', () => {
  it('inclui o cardio na cópia JSON e restaura-o', async () => {
    const base = new ForjaDB(`teste-cardio-${Math.random()}`);
    await base.cardio.add(c({ id: 'k', distanciaM: 5000, notas: 'Parque, "fácil"' }));
    const copia = await criarCopia(base);
    expect(copia.versao).toBe(3);
    expect(copia.cardio).toHaveLength(1);

    const outra = new ForjaDB(`teste-cardio-${Math.random()}`);
    await outra.cardio.add(c({ id: 'velho' }));
    await restaurarCopia(validarCopia(JSON.parse(JSON.stringify(copia))), outra);
    expect((await outra.cardio.toArray()).map((x) => x.id)).toEqual(['k']);
  });

  it('abre cópias antigas (versão 1) sem cardio', () => {
    const v1 = { app: 'forja', versao: 1, exportadaEm: '', exercicios: [], rotinas: [], sessoes: [], definicoes: [] };
    expect(validarCopia(v1).cardio).toEqual([]);
    expect(() => validarCopia({ ...v1, versao: 2 })).toThrow(/cardio/);
  });

  it('CSV com uma linha por atividade', () => {
    const copia = { app: 'forja', versao: 2, exportadaEm: '', exercicios: [], rotinas: [], sessoes: [], definicoes: [],
      cardio: [c({ data: Date.UTC(2026, 11, 6, 8), distanciaM: 5000, duracaoSeg: 1500, fcMedia: 150, rpe: 7, notas: 'Parque, "fácil"' })] } as const;
    const [cab, linha] = cardioEmCsv(validarCopia(copia)).split('\n');
    expect(cab).toBe('data,modalidade,duracao_seg,duracao,distancia_km,ritmo,fc_media,rpe,notas');
    expect(linha).toBe('2026-12-06T08:00:00.000Z,Corrida,1500,25:00,5,5:00 /km,150,7,"Parque, ""fácil"""');
  });
});
