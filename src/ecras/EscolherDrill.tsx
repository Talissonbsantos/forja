import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, novoId, type Drill, type ModalidadeCombate } from '../db';
import { MODALIDADES_COMBATE, modalidadeCombate } from '../combate';
import { IconeFechar, IconeLixo } from '../Icones';

const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Biblioteca de Drills. Com `selecionados` serve para escolher os Drills de uma sessão ou Bloco
 * (toque marca e desmarca); sem eles é só a biblioteca, onde se criam e apagam Drills próprios.
 */
export function EscolherDrill(props: {
  modalidade?: ModalidadeCombate;
  selecionados?: string[];
  aoMudar?: (ids: string[]) => void;
  aoFechar: () => void;
}) {
  const drills = useLiveQuery(() => db.drills.orderBy('nome').toArray());
  const escolher = props.selecionados != null;
  const [modalidade, setModalidade] = useState<ModalidadeCombate | ''>(props.modalidade ?? '');
  const [texto, setTexto] = useState('');
  const [criar, setCriar] = useState(false);
  const [novo, setNovo] = useState({ nome: '', categoria: '' });
  const [apagar, setApagar] = useState<string | null>(null);
  const sel = props.selecionados ?? [];

  const filtrados = useMemo(() => {
    const t = normalizar(texto.trim());
    return (drills ?? []).filter((d) => (!modalidade || d.modalidade === modalidade) && (!t || normalizar(`${d.nome} ${d.categoria}`).includes(t)));
  }, [drills, texto, modalidade]);

  // Agrupa por categoria, pela ordem em que aparecem.
  const grupos = useMemo(() => {
    const m = new Map<string, Drill[]>();
    for (const d of filtrados) {
      const k = modalidade ? d.categoria : `${modalidadeCombate(d.modalidade).nome}: ${d.categoria}`;
      m.set(k, [...(m.get(k) ?? []), d]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt'));
  }, [filtrados, modalidade]);

  const categorias = useMemo(() => [...new Set((drills ?? []).filter((d) => d.modalidade === (modalidade || 'muaythai')).map((d) => d.categoria))], [drills, modalidade]);

  const alternar = (id: string) => props.aoMudar?.(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);

  const guardarNovo = async () => {
    const nome = novo.nome.trim();
    if (!nome) return;
    const d: Drill = { id: `p-${novoId()}`, nome, modalidade: modalidade || 'muaythai', categoria: novo.categoria.trim() || 'Os meus drills', personalizado: true };
    await db.drills.add(d);
    if (escolher) props.aoMudar?.([...sel, d.id]);
    setNovo({ nome: '', categoria: '' });
    setCriar(false);
  };

  return (
    <div className="folha" role="dialog" aria-modal="true" aria-label={escolher ? 'Escolher Drills' : 'Biblioteca de Drills'}>
      <div className="ecra">
        <div className="ecra-corpo">
          <div className="linha entre">
            <h1 className="titulo-ecra" style={{ fontSize: '1.75rem' }}>{criar ? 'Novo Drill' : escolher ? 'Escolher Drills' : 'Drills'}</h1>
            <button className="botao-icone botao" aria-label="Fechar" onClick={props.aoFechar}><IconeFechar /></button>
          </div>

          {criar ? (
            <div className="pilha">
              <label className="campo">Nome
                <input value={novo.nome} placeholder="Ex.: Jab, pontapé circular, joelhada" onChange={(e) => setNovo({ ...novo, nome: e.target.value })} autoFocus />
              </label>
              <label className="campo">Modalidade
                <select value={modalidade || 'muaythai'} onChange={(e) => setModalidade(e.target.value as ModalidadeCombate)}>
                  {MODALIDADES_COMBATE.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                </select>
              </label>
              <label className="campo">Categoria (opcional)
                <input value={novo.categoria} list="categorias-drill" placeholder="Ex.: Combinações" onChange={(e) => setNovo({ ...novo, categoria: e.target.value })} />
                <datalist id="categorias-drill">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
              </label>
              <button className="botao botao-principal" disabled={!novo.nome.trim()} onClick={guardarNovo}>Guardar Drill</button>
              <button className="botao botao-texto" onClick={() => setCriar(false)}>Voltar aos Drills</button>
            </div>
          ) : (
            <>
              <div className="modalidades" role="group" aria-label="Modalidade">
                <button aria-pressed={modalidade === ''} onClick={() => setModalidade('')}>Todas</button>
                {MODALIDADES_COMBATE.filter((m) => m.id !== 'outra').map((m) => (
                  <button key={m.id} aria-pressed={modalidade === m.id} onClick={() => setModalidade(m.id)}>{m.nome}</button>
                ))}
              </div>
              <input className="pesquisa" type="search" placeholder="Procurar Drill" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Procurar Drill" />
              {escolher && <span className="lima pequeno">{sel.length === 0 ? 'Toca nos Drills que vais treinar.' : sel.length === 1 ? '1 Drill escolhido.' : `${sel.length} Drills escolhidos.`}</span>}

              {grupos.map(([categoria, lista]) => (
                <section key={categoria} className="pilha" style={{ gap: 4 }}>
                  <h2 className="etiqueta-parte" style={{ textAlign: 'left' }}>{categoria}</h2>
                  <div className="lista">
                    {lista.map((d) => {
                      const marcado = sel.includes(d.id);
                      if (escolher) {
                        return (
                          <button key={d.id} className={`item-lista ${marcado ? 'feito' : ''}`} style={{ background: 'none', padding: '6px 0', color: 'inherit' }} aria-pressed={marcado} onClick={() => alternar(d.id)}>
                            <span className="marca">{marcado ? '✓' : ''}</span>
                            <span>{d.nome}</span>
                          </button>
                        );
                      }
                      return (
                        <div key={d.id} className="item">
                          <span>{d.nome}{d.personalizado && <span className="lima pequeno"> (teu)</span>}</span>
                          {d.personalizado && (apagar === d.id ? (
                            <span className="linha" style={{ gap: 4 }}>
                              <button className="botao" onClick={() => setApagar(null)}>Cancelar</button>
                              <button className="botao botao-perigo" onClick={async () => { await db.drills.delete(d.id); setApagar(null); }}>Apagar</button>
                            </span>
                          ) : (
                            <button className="botao botao-icone botao-perigo" aria-label={`Apagar ${d.nome}`} onClick={() => setApagar(d.id)}><IconeLixo /></button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
              {filtrados.length === 0 && <p className="lima">Nenhum Drill encontrado. Podes criar um novo.</p>}
              <button className="botao" onClick={() => setCriar(true)}>Criar Drill</button>
              {escolher && <button className="botao botao-principal" onClick={props.aoFechar}>Feito</button>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
