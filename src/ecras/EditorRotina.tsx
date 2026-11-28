import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, novoId, type Bloco, type Rotina, type SerieAlvo, type TipoSerie } from '../db';
import { nomeDoExercicio } from '../logica';
import { EscolherExercicio } from './EscolherExercicio';
import { IconeBaixo, IconeCima, IconeFechar, IconeLixo, IconeMais } from '../Icones';

export const NOMES_TIPO: Record<TipoSerie, string> = { aquecimento: 'Aquecimento', normal: 'Normal', drop: 'Drop set', falha: 'Até à falha' };
const SERIE_PADRAO: SerieAlvo = { tipo: 'normal', repsMin: 8, repsMax: 12, rpeAlvo: 8 };

const numero = (v: string) => (v === '' ? undefined : Number(v.replace(',', '.')));

export function EditorRotina(props: { rotinaId: string; aoFechar: () => void }) {
  const exercicios = useLiveQuery(() => db.exercicios.toArray());
  const [rotina, setRotina] = useState<Rotina | null>(null);
  const [escolher, setEscolher] = useState<{ bloco?: number } | null>(null);
  const [confirmarApagar, setConfirmarApagar] = useState(false);
  const nova = props.rotinaId === 'nova';

  useEffect(() => {
    if (nova) setRotina({ id: novoId(), nome: '', blocos: [], criadaEm: Date.now() });
    else db.rotinas.get(props.rotinaId).then((r) => setRotina(r ?? null));
  }, [props.rotinaId, nova]);

  if (!rotina || !exercicios) return null;

  const mudarBlocos = (f: (b: Bloco[]) => Bloco[]) => setRotina({ ...rotina, blocos: f(structuredClone(rotina.blocos)) });
  const guardar = async () => {
    await db.rotinas.put({ ...rotina, nome: rotina.nome.trim() || 'Rotina sem nome' });
    props.aoFechar();
  };

  if (escolher) {
    return (
      <EscolherExercicio
        aoFechar={() => setEscolher(null)}
        aoEscolher={(e) => {
          const item = { exercicioId: e.id, descansoSeg: 120, series: [SERIE_PADRAO, SERIE_PADRAO, SERIE_PADRAO].map((s) => ({ ...s })) };
          mudarBlocos((b) => {
            if (escolher.bloco != null) b[escolher.bloco].exercicios.push(item);
            else b.push({ id: novoId(), formato: 'series', exercicios: [item] });
            return b;
          });
          setEscolher(null);
        }}
      />
    );
  }

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <div className="linha entre">
          <h1 className="titulo-ecra" style={{ fontSize: '1.75rem' }}>{nova ? 'Nova Rotina' : 'Editar Rotina'}</h1>
          <button className="botao botao-icone" aria-label="Fechar sem guardar" onClick={props.aoFechar}><IconeFechar /></button>
        </div>
        <label className="campo">Nome
          <input value={rotina.nome} placeholder="Ex.: Push A" onChange={(e) => setRotina({ ...rotina, nome: e.target.value })} />
        </label>

        {rotina.blocos.map((bloco, bi) => (
          <div key={bloco.id} className="placa">
            <div className="linha entre">
              <span className="lima pequeno">{bloco.exercicios.length > 1 ? `Bloco ${bi + 1}, superset` : `Bloco ${bi + 1}`}</span>
              <div className="linha" style={{ gap: 0 }}>
                <button className="botao botao-icone" aria-label="Subir Bloco" disabled={bi === 0} onClick={() => mudarBlocos((b) => { [b[bi - 1], b[bi]] = [b[bi], b[bi - 1]]; return b; })}><IconeCima /></button>
                <button className="botao botao-icone" aria-label="Descer Bloco" disabled={bi === rotina.blocos.length - 1} onClick={() => mudarBlocos((b) => { [b[bi + 1], b[bi]] = [b[bi], b[bi + 1]]; return b; })}><IconeBaixo /></button>
              </div>
            </div>
            {bloco.exercicios.map((ex, ei) => (
              <div key={ei} className="pilha" style={{ gap: 8 }}>
                <div className="linha entre">
                  <strong style={{ fontSize: '1.125rem' }}>{nomeDoExercicio(exercicios, ex.exercicioId)}</strong>
                  <button
                    className="botao botao-icone botao-perigo"
                    aria-label="Remover exercício"
                    onClick={() => mudarBlocos((b) => { b[bi].exercicios.splice(ei, 1); return b.filter((x) => x.exercicios.length > 0); })}
                  ><IconeLixo /></button>
                </div>
                <div className="grelha-serie lima pequeno" style={{ gridTemplateColumns: '1.6fr 1fr 1fr 1fr 44px', padding: 0, gap: 6 }}>
                  <span>Tipo</span><span>Reps mín.</span><span>Reps máx.</span><span>RPE alvo</span><span />
                </div>
                {ex.series.map((s, si) => {
                  const mudar = (p: Partial<SerieAlvo>) => mudarBlocos((b) => { Object.assign(b[bi].exercicios[ei].series[si], p); return b; });
                  return (
                    <div key={si} className="grelha-serie campo" style={{ gridTemplateColumns: '1.6fr 1fr 1fr 1fr 44px', padding: 0, gap: 6 }}>
                      <select aria-label={`Tipo da Série ${si + 1}`} value={s.tipo} onChange={(e) => mudar({ tipo: e.target.value as TipoSerie })} style={{ fontSize: '0.875rem', padding: '0 6px' }}>
                        {Object.entries(NOMES_TIPO).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                      </select>
                      <input aria-label={`Reps mínimas da Série ${si + 1}`} inputMode="numeric" value={s.repsMin} onChange={(e) => mudar({ repsMin: numero(e.target.value) ?? 0 })} />
                      <input aria-label={`Reps máximas da Série ${si + 1}`} inputMode="numeric" value={s.repsMax} onChange={(e) => mudar({ repsMax: numero(e.target.value) ?? 0 })} />
                      <input aria-label={`RPE alvo da Série ${si + 1}`} inputMode="decimal" value={s.rpeAlvo ?? ''} onChange={(e) => mudar({ rpeAlvo: numero(e.target.value) })} />
                      <button className="botao botao-icone" aria-label={`Remover Série ${si + 1}`} onClick={() => mudarBlocos((b) => { b[bi].exercicios[ei].series.splice(si, 1); return b; })}><IconeLixo /></button>
                    </div>
                  );
                })}
                <div className="linha entre">
                  <button className="botao" onClick={() => mudarBlocos((b) => { const ss = b[bi].exercicios[ei].series; ss.push({ ...(ss[ss.length - 1] ?? SERIE_PADRAO) }); return b; })}>
                    <IconeMais /> Série
                  </button>
                  <label className="campo" style={{ flexDirection: 'row', alignItems: 'center' }}>Descanso (s)
                    <input style={{ width: '5.5em' }} inputMode="numeric" value={ex.descansoSeg} onChange={(e) => mudarBlocos((b) => { b[bi].exercicios[ei].descansoSeg = numero(e.target.value) ?? 0; return b; })} />
                  </label>
                </div>
              </div>
            ))}
            <button className="botao botao-texto" onClick={() => setEscolher({ bloco: bi })}>Juntar exercício em superset</button>
          </div>
        ))}

        <button className="botao" onClick={() => setEscolher({})}><IconeMais /> Adicionar exercício</button>
        <button className="botao botao-principal" onClick={guardar}>Guardar Rotina</button>
        {!nova && (
          confirmarApagar ? (
            <div className="aviso pilha">
              <span>Apagar a Rotina "{rotina.nome}"? As Sessões já feitas ficam no histórico.</span>
              <div className="linha">
                <button className="botao" style={{ flex: 1 }} onClick={() => setConfirmarApagar(false)}>Cancelar</button>
                <button className="botao botao-perigo" style={{ flex: 1 }} onClick={async () => { await db.rotinas.delete(rotina.id); props.aoFechar(); }}>Apagar Rotina</button>
              </div>
            </div>
          ) : (
            <button className="botao botao-texto botao-perigo" onClick={() => setConfirmarApagar(true)}>Apagar Rotina</button>
          )
        )}
      </div>
    </div>
  );
}
