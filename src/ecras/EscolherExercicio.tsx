import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, novoId, type Exercicio } from '../db';
import { EQUIPAMENTOS, MUSCULOS, PADROES } from '../biblioteca';
import { IconeFechar } from '../Icones';

const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function EscolherExercicio(props: { aoEscolher: (e: Exercicio) => void; aoFechar: () => void }) {
  const exercicios = useLiveQuery(() => db.exercicios.orderBy('nome').toArray());
  const [texto, setTexto] = useState('');
  const [musculo, setMusculo] = useState('');
  const [criar, setCriar] = useState(false);
  const [novo, setNovo] = useState({ nome: '', musculo: MUSCULOS[0], equipamento: EQUIPAMENTOS[0], padrao: PADROES[0] });

  const filtrados = useMemo(() => {
    const t = normalizar(texto.trim());
    return (exercicios ?? []).filter(
      (e) => (!musculo || e.musculo === musculo) && (!t || normalizar(`${e.nome} ${e.musculo} ${e.equipamento}`).includes(t)),
    );
  }, [exercicios, texto, musculo]);

  const guardarNovo = async () => {
    const nome = novo.nome.trim();
    if (!nome) return;
    const e: Exercicio = { id: `p-${novoId()}`, ...novo, nome, personalizado: true };
    await db.exercicios.add(e);
    props.aoEscolher(e);
  };

  return (
    <div className="folha" role="dialog" aria-label="Escolher exercício">
      <div className="ecra">
        <div className="ecra-corpo">
          <div className="linha entre">
            <h1 className="titulo-ecra" style={{ fontSize: '1.75rem' }}>{criar ? 'Novo exercício' : 'Exercícios'}</h1>
            <button className="botao-icone botao" aria-label="Fechar" onClick={props.aoFechar}><IconeFechar /></button>
          </div>

          {criar ? (
            <div className="pilha">
              <label className="campo">Nome
                <input value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} autoFocus />
              </label>
              <label className="campo">Músculo principal
                <select value={novo.musculo} onChange={(e) => setNovo({ ...novo, musculo: e.target.value })}>
                  {MUSCULOS.map((m) => <option key={m}>{m}</option>)}
                </select>
              </label>
              <label className="campo">Equipamento
                <select value={novo.equipamento} onChange={(e) => setNovo({ ...novo, equipamento: e.target.value })}>
                  {EQUIPAMENTOS.map((m) => <option key={m}>{m}</option>)}
                </select>
              </label>
              <label className="campo">Padrão de movimento
                <select value={novo.padrao} onChange={(e) => setNovo({ ...novo, padrao: e.target.value })}>
                  {PADROES.map((m) => <option key={m}>{m}</option>)}
                </select>
              </label>
              <button className="botao botao-principal" disabled={!novo.nome.trim()} onClick={guardarNovo}>Guardar exercício</button>
              <button className="botao botao-texto" onClick={() => setCriar(false)}>Voltar à biblioteca</button>
            </div>
          ) : (
            <>
              <input className="pesquisa" type="search" placeholder="Procurar exercício" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Procurar exercício" />
              <label className="campo">Músculo
                <select value={musculo} onChange={(e) => setMusculo(e.target.value)}>
                  <option value="">Todos</option>
                  {MUSCULOS.map((m) => <option key={m}>{m}</option>)}
                </select>
              </label>
              <div className="lista">
                {filtrados.map((e) => (
                  <button key={e.id} className="item" onClick={() => props.aoEscolher(e)}>
                    <span>{e.nome}</span>
                    <span className="lima pequeno" style={{ textAlign: 'right' }}>{e.musculo}, {e.equipamento}</span>
                  </button>
                ))}
                {filtrados.length === 0 && <p className="lima">Nenhum exercício encontrado. Podes criar um novo.</p>}
              </div>
              <button className="botao" onClick={() => setCriar(true)}>Criar exercício</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
