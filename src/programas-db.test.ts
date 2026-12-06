import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { ForjaDB } from './db';
import { EXERCICIOS_BASE } from './biblioteca';
import { criarCopia, restaurarCopia, validarCopia } from './backup';
import { criarPrograma } from './modelos';
import { ajustarRotina, proximaSessao } from './periodizacao';
import { sessaoDeRotina } from './logica';

describe('Programas na base de dados', () => {
  it('quem atualiza a app fica com as tabelas novas sem perder dados', async () => {
    const nome = `teste-v6-${Math.random()}`;
    const velha = new Dexie(nome);
    velha.version(5).stores({ exercicios: 'id, nome, musculo', rotinas: 'id, nome', sessoes: 'id, inicio, fim', definicoes: 'id', cardio: 'id, data, tipo', combate: 'id, data, modalidade', drills: 'id, nome, modalidade' });
    await velha.table('rotinas').add({ id: 'r', nome: 'A', blocos: [], criadaEm: 0 });
    velha.close();
    const nova = new ForjaDB(nome);
    expect(await nova.rotinas.count()).toBe(1);
    expect(await nova.programas.count()).toBe(0);
    expect(await nova.epocas.count()).toBe(0);
  });

  it('a cópia de segurança leva Programas e Épocas; as antigas abrem sem eles', async () => {
    const base = new ForjaDB(`teste-copia-p-${Math.random()}`);
    const { programa, rotinas } = criarPrograma({ objetivo: 'forca', nivel: 'avancado', divisao: 'superior-inferior', diasPorSemana: 4, semanas: 6 }, EXERCICIOS_BASE);
    await base.rotinas.bulkAdd(rotinas);
    await base.programas.add(programa);
    await base.epocas.add({ id: 'e', nome: 'Época', programas: [programa.id], criadaEm: 0 });
    const copia = await criarCopia(base);
    expect(copia.versao).toBe(4);
    const outra = new ForjaDB(`teste-copia-p-${Math.random()}`);
    await restaurarCopia(validarCopia(JSON.parse(JSON.stringify(copia))), outra);
    expect(await outra.programas.get(programa.id)).toMatchObject({ nome: programa.nome });
    expect(await outra.epocas.count()).toBe(1);
    const v3 = { app: 'forja', versao: 3, exportadaEm: '', exercicios: [], rotinas: [], sessoes: [], definicoes: [], cardio: [], combate: [], drills: [] };
    expect(validarCopia(v3)).toMatchObject({ programas: [], epocas: [] });
    expect(() => validarCopia({ ...v3, versao: 4 })).toThrow(/programas/);
  });

  it('a Sessão do Programa leva os ajustes da semana e avança o Programa ao terminar', () => {
    const { programa, rotinas } = criarPrograma({ objetivo: 'hipertrofia', nivel: 'intermedio', divisao: 'corpo-inteiro', diasPorSemana: 3, semanas: 4 }, EXERCICIOS_BASE);
    const deload = programa.semanas.findIndex((s) => s.fase === 'deload');
    const s = sessaoDeRotina(ajustarRotina(rotinas[0], programa.semanas[deload]));
    expect(s.exercicios[0].alvo!.length).toBe(2);
    expect(s.exercicios[0].alvo![0].rpeAlvo).toBe(6);
    s.programa = { id: programa.id, semana: 0, dia: 0, turno: 0 };
    s.fim = Date.now();
    expect(proximaSessao(programa, [s])).toEqual({ semana: 0, dia: 1, turno: 0 });
  });
});
