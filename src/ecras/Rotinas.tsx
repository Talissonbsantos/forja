import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { iniciarSessao } from '../acoes';

export function Rotinas(props: { aoEditar: (id: string) => void; aoAbrirSessao: () => void }) {
  const rotinas = useLiveQuery(() => db.rotinas.orderBy('nome').toArray());
  const exercicios = useLiveQuery(() => db.exercicios.toArray());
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
          const lista = r.blocos.flatMap((b) => b.exercicios.map((e) => nomes.get(e.exercicioId) ?? '?'));
          return (
            <div key={r.id} className="placa">
              <button className="item" style={{ minHeight: 0, padding: 0, flexDirection: 'column', alignItems: 'flex-start', gap: 4 }} onClick={() => props.aoEditar(r.id)}>
                <strong style={{ fontSize: '1.25rem' }}>{r.nome}</strong>
                <span className="lima pequeno">{lista.length ? lista.join(', ') : 'Sem exercícios'}</span>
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
      </div>
    </div>
  );
}
