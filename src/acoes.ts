import { db, type Programa, type Rotina } from './db';
import { sessaoDeRotina, sessaoLivre } from './logica';
import { ajustarRotina, type Posicao } from './periodizacao';

export async function iniciarSessao(rotina?: Rotina) {
  const s = rotina ? sessaoDeRotina(rotina) : sessaoLivre();
  await db.sessoes.add(s);
  return s.id;
}

/** Começa a Sessão de um dia do Programa, com os ajustes da semana (séries, reps e RPE alvo). */
export async function iniciarSessaoDoPrograma(p: Programa, pos: Posicao) {
  const rotina = await db.rotinas.get(p.dias[pos.dia].rotinas[pos.turno]);
  if (!rotina) return null;
  const s = sessaoDeRotina(ajustarRotina(rotina, p.semanas[pos.semana]));
  s.programa = { id: p.id, semana: pos.semana, dia: pos.dia, turno: pos.turno };
  await db.sessoes.add(s);
  return s.id;
}

/** Começa um Programa: fica o único ativo (os outros ativos são dados como terminados). */
export async function comecarPrograma(p: Programa) {
  const agora = Date.now();
  await db.transaction('rw', db.programas, async () => {
    const ativos = (await db.programas.toArray()).filter((x) => x.iniciadoEm && !x.terminadoEm && x.id !== p.id);
    for (const a of ativos) await db.programas.update(a.id, { terminadoEm: agora });
    await db.programas.update(p.id, { iniciadoEm: agora, terminadoEm: undefined });
  });
}
