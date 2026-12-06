import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { contarSeries, corTempera, duracao, fmtKg, fmtRpe, nomeDoExercicio, rotinaDeSessao, volumeSessao } from '../logica';
import { fmtRecorde, NOMES_RECORDE, recordesDaSessao } from '../progresso';
import { IconeFechar } from '../Icones';

export function ResumoSessao(props: { sessaoId: string; aoFechar: () => void }) {
  const sessao = useLiveQuery(() => db.sessoes.get(props.sessaoId), [props.sessaoId]);
  const exercicios = useLiveQuery(() => db.exercicios.toArray());
  const todas = useLiveQuery(() => db.sessoes.toArray());
  const [nomeRotina, setNomeRotina] = useState('');
  const [guardada, setGuardada] = useState(false);
  const [confirmarApagar, setConfirmarApagar] = useState(false);
  if (!sessao || !exercicios || !todas) return null;
  const recordes = recordesDaSessao(sessao, todas);

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <div className="linha entre">
          <span className="lima" style={{ textTransform: 'capitalize' }}>{new Date(sessao.inicio).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <button className="botao botao-icone" aria-label="Fechar" onClick={props.aoFechar}><IconeFechar /></button>
        </div>
        <h1 className="titulo-ecra">{sessao.nome}</h1>
        <div className="linha" style={{ gap: 24 }}>
          <div className="pilha" style={{ gap: 0 }}><span className="num" style={{ fontSize: '1.75rem', fontWeight: 800 }}>{sessao.fim ? duracao(sessao.inicio, sessao.fim) : '–'}</span><span className="lima pequeno">Duração</span></div>
          <div className="pilha" style={{ gap: 0 }}><span className="num" style={{ fontSize: '1.75rem', fontWeight: 800 }}>{contarSeries(sessao)}</span><span className="lima pequeno">Séries efetivas</span></div>
          <div className="pilha" style={{ gap: 0 }}><span className="num" style={{ fontSize: '1.75rem', fontWeight: 800 }}>{fmtKg(Math.round(volumeSessao(sessao)))}</span><span className="lima pequeno">Volume (kg)</span></div>
        </div>

        {recordes.length > 0 && (
          <div className="aviso" style={{ fontWeight: 600 }}>
            {recordes.length === 1 ? 'Bateste 1 recorde nesta Sessão.' : `Bateste ${recordes.length} recordes nesta Sessão.`}
          </div>
        )}

        {sessao.exercicios.map((e, i) => (
          <div key={i} className="placa" style={{ gap: 8 }}>
            <strong>{nomeDoExercicio(exercicios, e.exercicioId)}</strong>
            {recordes.filter((r) => r.exercicioId === e.exercicioId).map((r) => (
              <div key={r.tipo} className="linha entre pequeno" style={{ flexWrap: "wrap", gap: 6 }}>
                <span className="selo-recorde">Recorde: {NOMES_RECORDE[r.tipo]}</span>
                <span className="num">{fmtRecorde(r)}{r.anterior != null && <span className="lima"> (antes {fmtRecorde({ tipo: r.tipo, valor: r.anterior })})</span>}</span>
              </div>
            ))}
            {e.series.map((x, j) => {
              const cor = x.tipo === 'aquecimento' ? null : corTempera(x.rpe);
              return (
                <div key={j} className="linha entre num" style={{ fontWeight: 600 }}>
                  <span className={x.tipo === 'aquecimento' ? 'lima' : undefined}>
                    {fmtKg(x.kg)} kg × {x.reps}{x.tipo === 'aquecimento' ? ' (aquecimento)' : x.tipo === 'drop' ? ' (drop)' : x.tipo === 'falha' ? ' (falha)' : ''}
                  </span>
                  {x.rpe != null && cor && (
                    <span style={{ background: cor.fundo, color: cor.texto, borderRadius: 8, padding: '2px 10px', fontWeight: 800 }}>RPE {fmtRpe(x.rpe)}</span>
                  )}
                </div>
              );
            })}
          </div>
        ))}

        {!sessao.rotinaId && !guardada && (
          <div className="placa">
            <strong>Guardar como Rotina</strong>
            <span className="lima pequeno">Os exercícios e as Séries desta Sessão passam a ser os alvos da nova Rotina.</span>
            <label className="campo">Nome da Rotina
              <input value={nomeRotina} placeholder="Ex.: Pernas B" onChange={(e) => setNomeRotina(e.target.value)} />
            </label>
            <button
              className="botao botao-principal"
              disabled={!nomeRotina.trim()}
              onClick={async () => {
                await db.rotinas.add(rotinaDeSessao(sessao, nomeRotina.trim()));
                await db.sessoes.update(sessao.id, { nome: nomeRotina.trim() });
                setGuardada(true);
              }}
            >
              Guardar Rotina
            </button>
          </div>
        )}
        {guardada && <div className="aviso">Rotina guardada. Está no separador Rotinas.</div>}

        {confirmarApagar ? (
          <div className="aviso pilha">
            <span>Apagar esta Sessão do histórico? Não é possível desfazer.</span>
            <div className="linha">
              <button className="botao" style={{ flex: 1 }} onClick={() => setConfirmarApagar(false)}>Cancelar</button>
              <button className="botao botao-perigo" style={{ flex: 1 }} onClick={async () => { await db.sessoes.delete(sessao.id); props.aoFechar(); }}>Apagar Sessão</button>
            </div>
          </div>
        ) : (
          <button className="botao botao-texto botao-perigo" onClick={() => setConfirmarApagar(true)}>Apagar Sessão</button>
        )}
      </div>
    </div>
  );
}
