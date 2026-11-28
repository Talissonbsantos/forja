import { db, type Rotina } from './db';
import { sessaoDeRotina, sessaoLivre } from './logica';

export async function iniciarSessao(rotina?: Rotina) {
  const s = rotina ? sessaoDeRotina(rotina) : sessaoLivre();
  await db.sessoes.add(s);
  return s.id;
}

