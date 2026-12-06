import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type DivisaoHyrox } from '../db';
import { iniciarSessao } from '../acoes';
import { eCronometrado, exerciciosDoBloco, NOMES_DIVISAO, nomeDoBloco, resumoFormato, rotinaHyrox } from '../circuitos';

export function Rotinas(props: { aoEditar: (id: string) => void; aoAbrirSessao: () => void }) {
  const rotinas = useLiveQuery(() => db.rotinas.orderBy('nome').toArray());
  const exercicios = useLiveQuery(() => db.exercicios.toArray());
  const [hyrox, setHyrox] = useState<DivisaoHyrox | null>(null);
  if (!rotinas || !exercicios) return null;
  const nomes = new Map(exercicios.map((e) => [e.id, e.nome]));

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <div className="linha entre">
          <h1 className="titulo-ecra">Rotinas</h1>
          <button className="botao" onClick={() => props.aoEditar('nova')}>Criar Rotina</button>
        </div>
        {rotinas.length === 0 && (
          <p className="lima">Ainda não tens Rotinas. Uma Rotina é o modelo de um dia de treino, com os exercícios e as Séries alvo.</p>
        )}
        {rotinas.map((r) => {
          const lista = r.blocos.flatMap((b) => exerciciosDoBloco(b));
          const texto = r.blocos
            .map((b) => (eCronometrado(b) ? `${nomeDoBloco(b)} (${resumoFormato(b)})` : b.exercicios.map((e) => nomes.get(e.exercicioId) ?? '?').join(', ')))
            .filter(Boolean)
            .join(', ');
          return (
            <div key={r.id} className="placa">
              <button className="item" style={{ minHeight: 0, padding: 0, flexDirection: 'column', alignItems: 'flex-start', gap: 4 }} onClick={() => props.aoEditar(r.id)}>
                <strong style={{ fontSize: '1.25rem' }}>{r.nome}</strong>
                <span className="lima pequeno">{texto || 'Sem exercícios'}</span>
              </button>
              <div className="linha">
                <button className="botao" style={{ flex: 1 }} onClick={() => props.aoEditar(r.id)}>Editar</button>
                <button
                  className="botao botao-principal"
                  style={{ flex: 2, minHeight: 'var(--toque)', fontSize: '1.0625rem' }}
                  disabled={lista.length === 0}
                  onClick={async () => {
                    await iniciarSessao(r);
                    props.aoAbrirSessao();
                  }}
                >
                  Começar Sessão
                </button>
              </div>
            </div>
          );
        })}

        <section className="placa">
          <h2 className="subtitulo">Simulação Hyrox</h2>
          <span className="lima pequeno">
            Cria uma Rotina com a prova completa: 8 × 1 km de corrida, cada um seguido de uma estação, com as cargas oficiais da divisão. Na Sessão registas o tempo de cada troço.
          </span>
          <label className="campo">Divisão
            <select value={hyrox ?? ''} onChange={(e) => setHyrox((e.target.value || null) as DivisaoHyrox | null)}>
              <option value="">Escolhe a divisão</option>
              {Object.entries(NOMES_DIVISAO).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
          </label>
          <button className="botao" disabled={!hyrox} onClick={async () => { await db.rotinas.add(rotinaHyrox(hyrox!)); setHyrox(null); }}>Criar Rotina Hyrox</button>
        </section>
      </div>
    </div>
  );
}
