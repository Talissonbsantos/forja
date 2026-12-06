import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { ForjaDB, type BlocoCronometrado, type BlocoNaSessao, type Rotina, type Sessao } from './db';
import { EXERCICIOS_BASE } from './biblioteca';
import {
  comecar,
  decorrido,
  descansoCircuito,
  fmtItem,
  fmtTempo,
  nomeDoBloco,
  ordenarPorParte,
  resumoPlano,
  itemDaRonda,
  lerTempo,
  limparSessao,
  marcar,
  melhorAnterior,
  novoBloco,
  passosDaSessao,
  pausar,
  pontuacao,
  relogio,
  rotinaHyrox,
  sinal,
  terminar,
  totaisHyrox,
  trocoAtual,
  trocosDoResultado,
  trocosHyrox,
} from './circuitos';
import { rotinaDeSessao, sessaoDeRotina } from './logica';

const bloco = (p: Partial<BlocoCronometrado> & Pick<BlocoCronometrado, 'formato'>): BlocoCronometrado => ({
  id: 'b',
  itens: [
    { exercicioId: 'burpee', quantidade: 10, unidade: 'reps' },
    { exercicioId: 'wall-ball', quantidade: 15, unidade: 'reps', kg: 6 },
  ],
  rondas: 1,
  ...p,
});

/** Resultado com o relógio a arrancar no instante 0 (sem preparação). */
const aCorrer = (plano: BlocoCronometrado): BlocoNaSessao => ({ plano, depoisDe: 0, inicio: 0, pausaMs: 0, rondas: 0, repsExtra: 0, parciais: [] });

describe('tempo', () => {
  it('formata e lê m:ss e h:mm:ss', () => {
    expect(fmtTempo(0)).toBe('0:00');
    expect(fmtTempo(65)).toBe('1:05');
    expect(fmtTempo(3725)).toBe('1:02:05');
    expect(lerTempo('18:42')).toBe(1122);
    expect(lerTempo('1:02:05')).toBe(3725);
    expect(lerTempo('90')).toBe(90);
    expect(lerTempo('1:x')).toBeNull();
  });
});

describe('relógio', () => {
  it('conta a preparação antes de arrancar', () => {
    const e = relogio(bloco({ formato: 'amrap', duracaoSeg: 600 }), -2500);
    expect(e).toMatchObject({ fase: 'preparar', mostrador: 3 });
  });

  it('AMRAP conta para trás e acaba no tempo', () => {
    const b = bloco({ formato: 'amrap', duracaoSeg: 600 });
    expect(relogio(b, 0)).toMatchObject({ fase: 'trabalho', mostrador: 600, decrescente: true });
    expect(relogio(b, 599_100).mostrador).toBe(1);
    expect(relogio(b, 600_000).fase).toBe('fim');
  });

  it('EMOM muda de ronda a cada intervalo', () => {
    const b = bloco({ formato: 'emom', rondas: 10, intervaloSeg: 60 });
    expect(relogio(b, 59_000)).toMatchObject({ ronda: 1, mostrador: 1 });
    expect(relogio(b, 60_000)).toMatchObject({ ronda: 2, mostrador: 60 });
    expect(relogio(b, 599_999).ronda).toBe(10);
    expect(relogio(b, 600_000).fase).toBe('fim');
  });

  it('Intervalos alternam trabalho e descanso, sem descanso no fim (Tabata)', () => {
    const b = bloco({ formato: 'intervalos', rondas: 8, trabalhoSeg: 20, descansoSeg: 10 });
    expect(relogio(b, 5_000)).toMatchObject({ fase: 'trabalho', ronda: 1, mostrador: 15 });
    expect(relogio(b, 25_000)).toMatchObject({ fase: 'descanso', ronda: 1, mostrador: 5 });
    expect(relogio(b, 30_000)).toMatchObject({ fase: 'trabalho', ronda: 2 });
    // 8 × 20 s + 7 × 10 s = 230 s
    expect(relogio(b, 229_000)).toMatchObject({ fase: 'trabalho', ronda: 8 });
    expect(relogio(b, 230_000).fase).toBe('fim');
  });

  it('For Time conta para cima e para no limite', () => {
    const b = bloco({ formato: 'fortime', duracaoSeg: 600 });
    expect(relogio(b, 61_500)).toMatchObject({ fase: 'trabalho', mostrador: 61, decrescente: false });
    expect(relogio(b, 600_000)).toMatchObject({ fase: 'fim', mostrador: 600 });
    expect(relogio(bloco({ formato: 'fortime' }), 9e6).fase).toBe('trabalho');
  });

  it('desconta as pausas', () => {
    let r = aCorrer(bloco({ formato: 'fortime' }));
    r = pausar(r, 10_000);
    expect(decorrido(r, 50_000)).toBe(10_000);
    r = pausar(r, 50_000);
    expect(decorrido(r, 55_000)).toBe(15_000);
  });

  it('dá sinal na mudança de fase, na contagem 3-2-1 e no fim', () => {
    const b = bloco({ formato: 'intervalos', rondas: 2, trabalhoSeg: 20, descansoSeg: 10 });
    expect(sinal(relogio(b, 19_900), relogio(b, 20_100))).toBe('longo');
    expect(sinal(relogio(b, 16_900), relogio(b, 17_100))).toBe('curto');
    expect(sinal(relogio(b, 10_000), relogio(b, 10_500))).toBeNull();
    expect(sinal(relogio(b, 49_900), relogio(b, 50_000))).toBe('fim');
    expect(sinal(relogio(b, null), relogio(b, -5000))).toBeNull();
  });
});

describe('registo de resultados', () => {
  it('começa com 5 s de preparação', () => {
    const r = comecar({ plano: bloco({ formato: 'amrap', duracaoSeg: 60 }), depoisDe: 2 }, 1000);
    expect(r.inicio).toBe(6000);
    expect(r.depoisDe).toBe(2);
    expect(relogio(r.plano as BlocoCronometrado, decorrido(r, 1000)).fase).toBe('preparar');
  });

  it('AMRAP: conta rondas e soma reps a mais', () => {
    const b = bloco({ formato: 'amrap', duracaoSeg: 600 });
    let r = aCorrer(b);
    r = marcar(r, 100_000);
    r = marcar(r, 200_000);
    r = terminar(r, 999_000, true);
    expect(r.fim).toBe(600_000);
    expect(pontuacao({ ...r, repsExtra: 12 })?.texto).toBe('2 rondas + 12 reps');
  });

  it('For Time: um parcial por troço e termina sozinho no último', () => {
    const b = bloco({ formato: 'fortime', rondas: 2 });
    let r = aCorrer(b);
    expect(trocoAtual(r)).toEqual({ ronda: 1, item: 0 });
    r = marcar(r, 30_000);
    r = marcar(r, 70_000);
    expect(trocoAtual(r)).toEqual({ ronda: 2, item: 0 });
    r = marcar(r, 100_000);
    r = marcar(r, 142_400);
    expect(r.fim).toBe(142_400);
    expect(r.terminado).toBe(true);
    expect(r.tempoSeg).toBe(142);
    expect(pontuacao(r)?.texto).toBe('2:22');
    expect(marcar(r, 200_000)).toBe(r);
  });

  it('For Time fora do limite fica com os troços feitos', () => {
    let r = aCorrer(bloco({ formato: 'fortime', rondas: 3, duracaoSeg: 300 }));
    r = marcar(r, 60_000);
    r = marcar(r, 120_000);
    r = marcar(r, 200_000);
    r = terminar(r, 310_000, true);
    expect(r).toMatchObject({ terminado: false, tempoSeg: 300, rondas: 1 });
    expect(pontuacao({ ...r, repsExtra: 4 })?.texto).toBe('Fora de tempo, 1 ronda + 4 reps');
  });

  it('Circuito: rondas com descanso entre elas', () => {
    const b = bloco({ formato: 'circuito', rondas: 3, descansoSeg: 60 });
    let r = aCorrer(b);
    r = marcar(r, 90_000);
    expect(descansoCircuito(r, 100_000)).toBe(50);
    expect(descansoCircuito(r, 150_000)).toBe(0);
    r = marcar(r, 240_000);
    r = marcar(r, 400_000);
    expect(r.fim).toBe(400_000);
    expect(pontuacao(r)?.texto).toBe('3 rondas em 6:40');
  });

  it('EMOM: rondas completas quando acaba o relógio ou até onde se chegou', () => {
    const b = bloco({ formato: 'emom', rondas: 10, intervaloSeg: 60 });
    expect(terminar(aCorrer(b), 700_000, true).rondas).toBe(10);
    expect(terminar(aCorrer(b), 250_000).rondas).toBe(4);
    expect(pontuacao(terminar(aCorrer(b), 700_000, true))?.texto).toBe('10 de 10 rondas');
  });

  it('melhor resultado anterior: menor tempo ou mais rondas', () => {
    const sessao = (id: string, r: BlocoNaSessao): Sessao => ({ id, nome: 'X', inicio: Number(id), fim: Number(id) + 1, exercicios: [], blocos: [r] });
    const ft = bloco({ formato: 'fortime', id: 'ft' });
    const feito = (seg: number): BlocoNaSessao => ({ ...aCorrer(ft), fim: seg * 1000, tempoSeg: seg, terminado: true });
    const sessoes = [sessao('1', feito(300)), sessao('2', feito(280)), sessao('3', feito(320))];
    expect(melhorAnterior(sessoes, 'ft')?.pontuacao.texto).toBe('4:40');
    expect(melhorAnterior(sessoes, 'ft', '2')?.pontuacao.texto).toBe('5:00');
    expect(melhorAnterior(sessoes, 'outro')).toBeNull();

    const am = bloco({ formato: 'amrap', id: 'am', duracaoSeg: 60 });
    const a = (rondas: number, repsExtra: number): BlocoNaSessao => ({ ...aCorrer(am), fim: 1, rondas, repsExtra });
    expect(melhorAnterior([sessao('1', a(5, 3)), sessao('2', a(5, 10)), sessao('3', a(4, 30))], 'am')?.pontuacao.texto).toBe('5 rondas + 10 reps');
  });
});

describe('Blocos na Sessão', () => {
  const rotina: Rotina = {
    id: 'r',
    nome: 'Força + metcon',
    criadaEm: 0,
    blocos: [
      { id: 's1', formato: 'series', exercicios: [{ exercicioId: 'agachamento-com-barra', descansoSeg: 180, series: [{ tipo: 'normal', repsMin: 5, repsMax: 5 }] }] },
      novoBloco('emom'),
      { id: 's2', formato: 'series', exercicios: [{ exercicioId: 'remada-curvada-com-barra', descansoSeg: 120, series: [] }, { exercicioId: 'supino-com-barra', descansoSeg: 120, series: [] }] },
      { ...novoBloco('amrap'), id: 'final' },
    ],
  };

  it('mantém a ordem da Rotina', () => {
    const s = sessaoDeRotina(rotina);
    expect(s.exercicios).toHaveLength(3);
    expect(s.blocos?.map((b) => b.depoisDe)).toEqual([1, 3]);
    expect(passosDaSessao(s)).toEqual([
      { tipo: 'exercicio', i: 0 },
      { tipo: 'bloco', i: 0 },
      { tipo: 'exercicio', i: 1 },
      { tipo: 'exercicio', i: 2 },
      { tipo: 'bloco', i: 1 },
    ]);
  });

  it('ao terminar, tira o que ficou por fazer e acerta as posições', () => {
    const s = sessaoDeRotina(rotina);
    s.exercicios[0].series.push({ tipo: 'normal', kg: 100, reps: 5, feitaEm: 0 });
    s.exercicios[2].series.push({ tipo: 'normal', kg: 80, reps: 8, feitaEm: 0 });
    s.blocos![1] = terminar({ ...aCorrer(s.blocos![1].plano as BlocoCronometrado), depoisDe: 3 }, 1e6, true);
    const limpa = limparSessao(s);
    expect(limpa.exercicios.map((e) => e.exercicioId)).toEqual(['agachamento-com-barra', 'supino-com-barra']);
    expect(limpa.blocos).toHaveLength(1);
    expect(limpa.blocos![0]).toMatchObject({ depoisDe: 2 });
    expect(limpa.blocos![0].plano.id).toBe('final');
  });

  it('guardar como Rotina mantém os Blocos cronometrados no sítio', () => {
    const s = sessaoDeRotina(rotina);
    s.exercicios.forEach((e) => e.series.push({ tipo: 'normal', kg: 50, reps: 10, feitaEm: 0 }));
    const r = rotinaDeSessao(s, 'Cópia');
    expect(r.blocos.map((b) => b.formato)).toEqual(['series', 'emom', 'series', 'series', 'amrap']);
  });
});

describe('Hyrox', () => {
  it('tem 8 × (1 km de corrida + estação) com as cargas da divisão', () => {
    const t = trocosHyrox('open-m');
    expect(t).toHaveLength(16);
    expect(t.filter((x) => x.exercicioId === 'corrida')).toHaveLength(8);
    expect(t[3]).toMatchObject({ exercicioId: 'sled-push', quantidade: 50, kg: 152 });
    expect(t[15]).toMatchObject({ exercicioId: 'wall-ball', quantidade: 100, kg: 6 });
    expect(trocosHyrox('pro-m')[3].kg).toBe(202);
    expect(trocosHyrox('open-f')[11].kg).toBe(16);
  });

  it('todos os exercícios da prova existem na biblioteca', () => {
    const ids = new Set(EXERCICIOS_BASE.map((e) => e.id));
    for (const t of trocosHyrox('pro-f')) expect(ids.has(t.exercicioId), t.exercicioId).toBe(true);
  });

  it('calcula o tempo de cada troço, os totais e compara com a melhor prova', () => {
    const plano = rotinaHyrox('open-m').blocos[0] as BlocoCronometrado;
    let r = aCorrer(plano);
    let t = 0;
    for (let i = 0; i < 16; i++) {
      t += i % 2 === 0 ? 300_000 : 240_000; // 5:00 por km, 4:00 por estação
      r = marcar(r, t);
    }
    expect(r.terminado).toBe(true);
    expect(pontuacao(r)?.texto).toBe('1:12:00');
    const anterior = { ...r, parciais: r.parciais!.map((p, i) => p + (i + 1) * 1000) }; // 1 s mais lento por troço
    const trocos = trocosDoResultado(r, [anterior]);
    expect(trocos[0]).toMatchObject({ corrida: true, seg: 300, melhor: 301 });
    expect(trocos[1]).toMatchObject({ exercicioId: 'skierg', corrida: false, seg: 240 });
    expect(totaisHyrox(trocos)).toEqual({ corrida: 2400, estacoes: 1920 });
  });
});

describe('migração da base de dados', () => {
  it('a versão 2 junta os exercícios novos a uma base antiga sem tocar nos personalizados', async () => {
    const nome = 'forja-migracao';
    const antiga = new Dexie(nome);
    antiga.version(1).stores({ exercicios: 'id, nome, musculo', rotinas: 'id, nome', sessoes: 'id, inicio, fim', definicoes: 'id' });
    await antiga.open();
    await antiga.table('exercicios').bulkAdd([
      EXERCICIOS_BASE[0],
      { id: 'p-1', nome: 'Meu exercício', musculo: 'Peito', equipamento: 'Barra', padrao: 'Isolamento', personalizado: true },
    ]);
    antiga.close();

    const nova = new ForjaDB(nome);
    await nova.open();
    expect(await nova.exercicios.get('skierg')).toBeTruthy();
    expect(await nova.exercicios.get('p-1')).toMatchObject({ nome: 'Meu exercício' });
    expect(await nova.exercicios.count()).toBe(EXERCICIOS_BASE.length + 1);
    nova.close();
    await Dexie.delete(nome);
  });
});

describe('séries de Tabata e exercício por ronda', () => {
  const tabata = bloco({ formato: 'intervalos', rondas: 8, trabalhoSeg: 20, descansoSeg: 10, series: 5, descansoSeriesSeg: 60, alternar: true });

  it('repete o Tabata com descanso entre séries', () => {
    // Uma série: 8 × 20 + 7 × 10 = 230 s; ciclo com descanso = 290 s; total = 5 × 230 + 4 × 60 = 1390 s.
    expect(relogio(tabata, 5_000)).toMatchObject({ fase: 'trabalho', serie: 1, ronda: 1 });
    expect(relogio(tabata, 235_000)).toMatchObject({ fase: 'descanso', entreSeries: true, serie: 1, mostrador: 55 });
    expect(relogio(tabata, 290_000)).toMatchObject({ fase: 'trabalho', serie: 2, ronda: 1, mostrador: 20 });
    expect(relogio(tabata, 290_000 + 25_000)).toMatchObject({ fase: 'descanso', serie: 2, ronda: 1 });
    expect(relogio(tabata, 1_389_000)).toMatchObject({ serie: 5, ronda: 8 });
    expect(relogio(tabata, 1_390_000).fase).toBe('fim');
  });

  it('dá sinal ao começar cada série', () => {
    expect(sinal(relogio(tabata, 289_900), relogio(tabata, 290_100))).toBe('longo');
  });

  it('conta as rondas de todas as séries', () => {
    expect(terminar(aCorrer(tabata), 2e6, true).rondas).toBe(40);
    expect(pontuacao(terminar(aCorrer(tabata), 2e6, true))?.texto).toBe('40 de 40 rondas');
    // A meio da 2.ª série, na 3.ª ronda: 8 + 2 rondas feitas.
    expect(terminar(aCorrer(tabata), 290_000 + 65_000).rondas).toBe(10);
    // No descanso entre séries: a série inteira conta.
    expect(terminar(aCorrer(tabata), 240_000).rondas).toBe(8);
  });

  it('alterna os exercícios ronda a ronda, pela ordem da lista', () => {
    expect(itemDaRonda(tabata, 1)).toBe(0);
    expect(itemDaRonda(tabata, 2)).toBe(1);
    expect(itemDaRonda(tabata, 3)).toBe(0);
    expect(itemDaRonda({ ...tabata, alternar: false }, 2)).toBeNull();
    expect(itemDaRonda(bloco({ formato: 'amrap', alternar: true }), 1)).toBeNull();
  });
});

describe('Rotina por partes', () => {
  it('ordena os Blocos por parte do dia, mantendo a ordem dentro de cada parte', () => {
    const b = (id: string, parte?: 'aquecimento' | 'principal' | 'final') => ({ id, parte });
    expect(ordenarPorParte([b('c', 'final'), b('p1'), b('a', 'aquecimento'), b('p2', 'principal')]).map((x) => x.id)).toEqual(['a', 'p1', 'p2', 'c']);
  });

  it('leva mobilidade, séries, Tabata e cardio para a Sessão pela ordem do dia', () => {
    const rotina: Rotina = {
      id: 'r',
      nome: 'Dia completo',
      criadaEm: 0,
      blocos: [
        { id: 'mob', formato: 'lista', parte: 'aquecimento', itens: [{ exercicioId: 'gato-camelo', quantidade: 30, unidade: 's' }] },
        { id: 's', formato: 'series', parte: 'principal', exercicios: [{ exercicioId: 'agachamento-com-barra', descansoSeg: 120, series: [] }] },
        { ...novoBloco('intervalos'), id: 'tab', parte: 'principal' },
        { id: 'run', formato: 'cardio', parte: 'final', tipo: 'corrida', duracaoSeg: 1200 },
      ],
    };
    const s = sessaoDeRotina(rotina);
    expect(s.exercicios[0].parte).toBe('principal');
    expect(passosDaSessao(s).map((p) => (p.tipo === 'bloco' ? s.blocos![p.i].plano.id : 'ex'))).toEqual(['mob', 'ex', 'tab', 'run']);
    expect(nomeDoBloco(s.blocos![1].plano)).toBe('Tabata');
    expect(nomeDoBloco(s.blocos![2].plano)).toBe('Corrida');
    expect(resumoPlano(s.blocos![2].plano)).toBe('20:00');
  });

  it('mobilidade e cardio terminam sem pontuação de relógio', () => {
    const lista: BlocoNaSessao = { plano: { id: 'l', formato: 'lista', itens: [] }, depoisDe: 0, inicio: 0 };
    const fim = terminar(lista, 5000);
    expect(fim.fim).toBe(5000);
    expect(pontuacao(fim)).toBeNull();
    expect(trocoAtual(fim)).toBeNull();
  });

  it('mostra só o nome quando o exercício não tem quantidade (Tabata)', () => {
    expect(fmtItem({ exercicioId: 'burpee', quantidade: 0, unidade: 's' }, 'Burpee')).toBe('Burpee');
    expect(fmtItem({ exercicioId: 'gato-camelo', quantidade: 30, unidade: 's' }, 'Gato-camelo')).toBe('30 s Gato-camelo');
  });
});
