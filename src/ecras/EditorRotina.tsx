import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db,
  novoId,
  type Bloco,
  type BlocoCardio,
  type BlocoCombate,
  type ModalidadeCombate,
  type TipoCombate,
  type BlocoCronometrado,
  type BlocoLista,
  type BlocoSeries,
  type Exercicio,
  type ItemBloco,
  type Parte,
  type Rotina,
  type SerieAlvo,
  type TipoCardio,
  type TipoSerie,
  type Unidade,
} from '../db';
import { nomeDoExercicio } from '../logica';
import { eCronometrado, NOMES_UNIDADE, novoBloco, ordenarPorParte, parteDe, PARTES, resumoFormato, unidadePadrao } from '../circuitos';
import { distanciaParaCampo, lerDistancia, MODALIDADES, modalidade } from '../cardio';
import { EscolherExercicio } from './EscolherExercicio';
import { EscolherDrill } from './EscolherDrill';
import { fmtRondas, MODALIDADES_COMBATE, modalidadeCombate, nomeDoDrill, tiposDe, tipoValido, tituloCombate } from '../combate';
import { IconeBaixo, IconeCima, IconeFechar, IconeLixo, IconeMais } from '../Icones';

export const NOMES_TIPO: Record<TipoSerie, string> = { aquecimento: 'Aquecimento', normal: 'Normal', drop: 'Drop set', falha: 'Até à falha' };
const SERIE_PADRAO: SerieAlvo = { tipo: 'normal', repsMin: 8, repsMax: 12, rpeAlvo: 8 };

const numero = (v: string) => (v === '' ? undefined : Number(v.replace(',', '.')));

/** O que se pode juntar a uma parte do dia, pela ordem mais útil em cada parte. */
type Opcao = 'series' | 'tabata' | 'emom' | 'amrap' | 'fortime' | 'circuito' | 'cardio' | 'combate' | 'lista';
const OPCOES: Record<Opcao, { nome: string; descricao: string }> = {
  series: { nome: 'Exercício com séries', descricao: 'Musculação: séries, reps e RPE alvo.' },
  tabata: { nome: 'Tabata / Intervalos', descricao: 'Trabalho e descanso fixos (Tabata 8 × 20 s / 10 s). Escolhes o exercício de cada ronda.' },
  emom: { nome: 'EMOM', descricao: 'No início de cada minuto fazes as reps da ronda e descansas o resto.' },
  amrap: { nome: 'AMRAP', descricao: 'O máximo de rondas no tempo dado.' },
  fortime: { nome: 'For Time', descricao: 'Tudo o mais depressa possível, com tempo limite opcional.' },
  circuito: { nome: 'Circuito', descricao: 'Rondas seguidas, com descanso entre rondas.' },
  cardio: { nome: 'Cardio', descricao: 'Corrida, bicicleta, remo… Fica também no registo de cardio.' },
  combate: { nome: 'Artes marciais', descricao: 'Rondas de Muay Thai, BJJ ou boxe com temporizador. Fica também no registo de combate.' },
  lista: { nome: 'Mobilidade', descricao: 'Lista de exercícios com tempo ou reps, para ir marcando.' },
};
const ORDEM_OPCOES: Record<Parte, Opcao[]> = {
  aquecimento: ['lista', 'cardio', 'combate', 'series', 'tabata', 'emom', 'circuito'],
  principal: ['series', 'combate', 'tabata', 'emom', 'amrap', 'fortime', 'circuito', 'cardio', 'lista'],
  final: ['cardio', 'lista', 'combate', 'tabata', 'emom', 'amrap', 'fortime', 'circuito', 'series'],
};

function novoDaOpcao(o: Opcao, parte: Parte): Bloco {
  switch (o) {
    case 'tabata':
      return { ...novoBloco('intervalos'), parte };
    case 'emom':
    case 'amrap':
    case 'fortime':
    case 'circuito':
      return { ...novoBloco(o), parte };
    case 'cardio':
      return { id: novoId(), formato: 'cardio', parte, tipo: 'corrida', duracaoSeg: 20 * 60 };
    case 'combate': {
      const m = modalidadeCombate('muaythai');
      return { id: novoId(), formato: 'combate', parte, modalidade: m.id, tipo: 'saco', rondas: m.rondas, rondaSeg: m.rondaSeg, descansoSeg: m.descansoSeg };
    }
    case 'lista':
      return { id: novoId(), formato: 'lista', parte, itens: [] };
    case 'series':
      return { id: novoId(), formato: 'series', parte, exercicios: [] };
  }
}

const porRonda = (b: BlocoCronometrado) => b.formato === 'intervalos' || b.formato === 'emom';

/** Lista com um item por ronda (vazio = por escolher), do tamanho das rondas. */
function itensPorRonda(b: BlocoCronometrado): ItemBloco[] {
  const vazio = (): ItemBloco => ({ exercicioId: '', quantidade: b.formato === 'emom' ? 10 : 0, unidade: b.formato === 'emom' ? 'reps' : 's' });
  const base = b.alternar ? b.itens : b.itens.slice(0, 1);
  return Array.from({ length: b.rondas }, (_, i) => base[i] ?? (b.alternar || !base[0] ? vazio() : { ...base[0] }));
}

/** O que se está a escolher na biblioteca. */
type Escolha =
  | { tipo: 'series'; bloco: number }
  | { tipo: 'item'; bloco: number }
  | { tipo: 'ronda'; bloco: number; ronda: number | 'todas' }
  | { tipo: 'drills'; bloco: number };

export function EditorRotina(props: { rotinaId: string; aoFechar: () => void }) {
  const exercicios = useLiveQuery(() => db.exercicios.toArray());
  const [rotina, setRotina] = useState<Rotina | null>(null);
  const [escolher, setEscolher] = useState<Escolha | null>(null);
  const [menu, setMenu] = useState<Parte | null>(null);
  const [confirmarApagar, setConfirmarApagar] = useState(false);
  const nova = props.rotinaId === 'nova';

  useEffect(() => {
    if (nova) setRotina({ id: novoId(), nome: '', blocos: [], criadaEm: Date.now() });
    else db.rotinas.get(props.rotinaId).then((r) => setRotina(r ?? null));
  }, [props.rotinaId, nova]);

  if (!rotina || !exercicios) return null;

  const mudarBlocos = (f: (b: Bloco[]) => Bloco[]) => setRotina({ ...rotina, blocos: f(structuredClone(rotina.blocos)) });
  const mudarBloco = (i: number, b: Bloco) => mudarBlocos((bs) => { bs[i] = b; return bs; });
  const guardar = async () => {
    const blocos = ordenarPorParte(rotina.blocos)
      .filter((b) => b.formato !== 'series' || b.exercicios.length > 0)
      .map((b) => (b.formato !== 'series' && 'itens' in b && b.formato !== 'lista' && porRonda(b) && b.itens.every((x) => !x.exercicioId) ? { ...b, itens: [] } : b));
    await db.rotinas.put({ ...rotina, nome: rotina.nome.trim() || 'Rotina sem nome', blocos });
    props.aoFechar();
  };

  if (escolher?.tipo === 'drills') {
    const b = rotina.blocos[escolher.bloco];
    if (b.formato === 'combate') {
      return <EscolherDrill modalidade={b.modalidade} selecionados={b.drills ?? []} aoMudar={(ids) => mudarBloco(escolher.bloco, { ...b, drills: ids })} aoFechar={() => setEscolher(null)} />;
    }
  }

  if (escolher) {
    return (
      <EscolherExercicio
        aoFechar={() => setEscolher(null)}
        aoEscolher={(e) => {
          mudarBlocos((bs) => {
            const b = bs[escolher.bloco];
            if (escolher.tipo === 'series' && b.formato === 'series') {
              b.exercicios.push({ exercicioId: e.id, descansoSeg: 120, series: [SERIE_PADRAO, SERIE_PADRAO, SERIE_PADRAO].map((s) => ({ ...s })) });
            } else if (escolher.tipo === 'ronda' && eCronometrado(b)) {
              const itens = itensPorRonda(b);
              const pos = escolher.ronda === 'todas' ? itens.map((_, i) => i) : [escolher.ronda];
              for (const i of pos) itens[i] = { ...itens[i], exercicioId: e.id };
              bs[escolher.bloco] = { ...b, itens, alternar: true };
            } else if (escolher.tipo === 'item' && (b.formato === 'lista' || eCronometrado(b))) {
              const unidade = unidadePadrao(e);
              const quantidade = unidade === 's' ? 30 : unidade === 'm' ? (e.padrao === 'Transporte' ? 50 : 500) : 10;
              b.itens.push({ exercicioId: e.id, unidade, quantidade });
            }
            return bs;
          });
          setEscolher(null);
        }}
      />
    );
  }

  const mover = (i: number, d: -1 | 1) => {
    const parte = parteDe(rotina.blocos[i]);
    let j = i + d;
    while (j >= 0 && j < rotina.blocos.length && parteDe(rotina.blocos[j]) !== parte) j += d;
    if (j < 0 || j >= rotina.blocos.length) return;
    mudarBlocos((b) => { [b[i], b[j]] = [b[j], b[i]]; return b; });
  };

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <div className="linha entre">
          <h1 className="titulo-ecra" style={{ fontSize: '1.75rem' }}>{nova ? 'Nova Rotina' : 'Editar Rotina'}</h1>
          <button className="botao botao-icone" aria-label="Fechar sem guardar" onClick={props.aoFechar}><IconeFechar /></button>
        </div>
        <label className="campo">Nome
          <input value={rotina.nome} placeholder="Ex.: Pernas + Tabata" onChange={(e) => setRotina({ ...rotina, nome: e.target.value })} />
        </label>

        {PARTES.map((parte) => {
          const daParte = rotina.blocos.map((b, i) => ({ b, i })).filter((x) => parteDe(x.b) === parte.id);
          return (
            <section key={parte.id} className="pilha parte">
              <h2 className="subtitulo">{parte.nome}</h2>
              {daParte.length === 0 && menu !== parte.id && (
                <span className="lima pequeno">{parte.id === 'aquecimento' ? 'Ex.: mobilidade articular, 5 min de bicicleta.' : parte.id === 'principal' ? 'Ex.: exercícios de força seguidos de um Tabata.' : 'Ex.: cardio, alongamentos.'}</span>
              )}
              {daParte.map(({ b, i }, k) => {
                const controlos = (
                  <div className="linha" style={{ gap: 0 }}>
                    <button className="botao botao-icone" aria-label="Subir" disabled={k === 0} onClick={() => mover(i, -1)}><IconeCima /></button>
                    <button className="botao botao-icone" aria-label="Descer" disabled={k === daParte.length - 1} onClick={() => mover(i, 1)}><IconeBaixo /></button>
                    <button className="botao botao-icone botao-perigo" aria-label="Remover" onClick={() => mudarBlocos((bs) => { bs.splice(i, 1); return bs; })}><IconeLixo /></button>
                  </div>
                );
                if (b.formato === 'series') {
                  return <CartaoSeries key={b.id} bloco={b} exercicios={exercicios} controlos={controlos} aoMudar={(nb) => mudarBloco(i, nb)} aoAdicionar={() => setEscolher({ tipo: 'series', bloco: i })} />;
                }
                if (b.formato === 'lista') {
                  return <CartaoLista key={b.id} bloco={b} exercicios={exercicios} controlos={controlos} aoMudar={(nb) => mudarBloco(i, nb)} aoAdicionar={() => setEscolher({ tipo: 'item', bloco: i })} />;
                }
                if (b.formato === 'combate') {
                  return <CartaoCombate key={b.id} bloco={b} controlos={controlos} aoMudar={(nb) => mudarBloco(i, nb)} aoEscolherDrills={() => setEscolher({ tipo: 'drills', bloco: i })} />;
                }
                if (b.formato === 'cardio') {
                  return <CartaoCardio key={b.id} bloco={b} controlos={controlos} aoMudar={(nb) => mudarBloco(i, nb)} />;
                }
                return (
                  <CartaoCronometrado
                    key={b.id}
                    bloco={b}
                    exercicios={exercicios}
                    controlos={controlos}
                    aoMudar={(nb) => mudarBloco(i, nb)}
                    aoAdicionar={() => setEscolher({ tipo: 'item', bloco: i })}
                    aoEscolherRonda={(ronda) => setEscolher({ tipo: 'ronda', bloco: i, ronda })}
                  />
                );
              })}
              {menu === parte.id ? (
                <div className="placa">
                  <div className="linha entre">
                    <strong>Adicionar a {parte.nome.toLowerCase()}</strong>
                    <button className="botao botao-icone" aria-label="Cancelar" onClick={() => setMenu(null)}><IconeFechar /></button>
                  </div>
                  <div className="lista">
                    {ORDEM_OPCOES[parte.id].map((o) => (
                      <button
                        key={o}
                        className="item"
                        onClick={() => {
                          const novo = novoDaOpcao(o, parte.id);
                          const indice = rotina.blocos.length;
                          mudarBlocos((bs) => [...bs, novo]);
                          setMenu(null);
                          if (o === 'series') setEscolher({ tipo: 'series', bloco: indice });
                        }}
                      >
                        <span className="pilha" style={{ gap: 2 }}>
                          <strong>{OPCOES[o].nome}</strong>
                          <span className="lima pequeno">{OPCOES[o].descricao}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <button className="botao" onClick={() => setMenu(parte.id)}><IconeMais /> Adicionar</button>
              )}
            </section>
          );
        })}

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

function Cabecalho(props: { titulo: string; detalhe?: string; controlos: ReactNode }) {
  return (
    <div className="linha entre" style={{ alignItems: 'flex-start' }}>
      <div className="pilha" style={{ gap: 2 }}>
        <strong style={{ fontSize: '1.125rem' }}>{props.titulo}</strong>
        {props.detalhe && <span className="lima pequeno">{props.detalhe}</span>}
      </div>
      {props.controlos}
    </div>
  );
}

/** Campo numérico, opcionalmente noutra escala (ex.: minutos guardados em segundos). */
function CampoNumero(props: { rotulo: string; valor?: number; aoMudar: (v: number | undefined) => void; escala?: number }) {
  const escala = props.escala ?? 1;
  return (
    <label className="campo">{props.rotulo}
      <input
        inputMode="numeric"
        value={props.valor == null ? '' : String(props.valor / escala).replace('.', ',')}
        onChange={(e) => { const v = numero(e.target.value); props.aoMudar(v == null || Number.isNaN(v) ? undefined : Math.round(v * escala)); }}
      />
    </label>
  );
}

function CartaoSeries(props: { bloco: BlocoSeries; exercicios: Exercicio[]; controlos: ReactNode; aoMudar: (b: BlocoSeries) => void; aoAdicionar: () => void }) {
  const { bloco } = props;
  const mudar = (f: (b: BlocoSeries) => void) => { const b = structuredClone(bloco); f(b); props.aoMudar(b); };
  return (
    <div className="placa">
      <Cabecalho titulo={bloco.exercicios.length > 1 ? 'Superset' : 'Exercício com séries'} controlos={props.controlos} />
      {bloco.exercicios.map((ex, ei) => (
        <div key={ei} className="pilha" style={{ gap: 8 }}>
          <div className="linha entre">
            <strong>{nomeDoExercicio(props.exercicios, ex.exercicioId)}</strong>
            {bloco.exercicios.length > 1 && (
              <button className="botao botao-icone botao-perigo" aria-label="Remover exercício" onClick={() => mudar((b) => { b.exercicios.splice(ei, 1); })}><IconeLixo /></button>
            )}
          </div>
          <div className="grelha-serie lima pequeno" style={{ gridTemplateColumns: '1.6fr 1fr 1fr 1fr 44px', padding: 0, gap: 6 }}>
            <span>Tipo</span><span>Reps mín.</span><span>Reps máx.</span><span>RPE alvo</span><span />
          </div>
          {ex.series.map((s, si) => {
            const m = (p: Partial<SerieAlvo>) => mudar((b) => { Object.assign(b.exercicios[ei].series[si], p); });
            return (
              <div key={si} className="grelha-serie campo" style={{ gridTemplateColumns: '1.6fr 1fr 1fr 1fr 44px', padding: 0, gap: 6 }}>
                <select aria-label={`Tipo da Série ${si + 1}`} value={s.tipo} onChange={(e) => m({ tipo: e.target.value as TipoSerie })} style={{ fontSize: '0.875rem', padding: '0 6px' }}>
                  {Object.entries(NOMES_TIPO).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                </select>
                <input aria-label={`Reps mínimas da Série ${si + 1}`} inputMode="numeric" value={s.repsMin} onChange={(e) => m({ repsMin: numero(e.target.value) ?? 0 })} />
                <input aria-label={`Reps máximas da Série ${si + 1}`} inputMode="numeric" value={s.repsMax} onChange={(e) => m({ repsMax: numero(e.target.value) ?? 0 })} />
                <input aria-label={`RPE alvo da Série ${si + 1}`} inputMode="decimal" value={s.rpeAlvo ?? ''} onChange={(e) => m({ rpeAlvo: numero(e.target.value) })} />
                <button className="botao botao-icone" aria-label={`Remover Série ${si + 1}`} onClick={() => mudar((b) => { b.exercicios[ei].series.splice(si, 1); })}><IconeLixo /></button>
              </div>
            );
          })}
          <div className="linha entre">
            <button className="botao" onClick={() => mudar((b) => { const ss = b.exercicios[ei].series; ss.push({ ...(ss[ss.length - 1] ?? SERIE_PADRAO) }); })}>
              <IconeMais /> Série
            </button>
            <label className="campo" style={{ flexDirection: 'row', alignItems: 'center' }}>Descanso (s)
              <input style={{ width: '5.5em' }} inputMode="numeric" value={ex.descansoSeg} onChange={(e) => mudar((b) => { b.exercicios[ei].descansoSeg = numero(e.target.value) ?? 0; })} />
            </label>
          </div>
        </div>
      ))}
      <button className="botao botao-texto" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={props.aoAdicionar}>
        {bloco.exercicios.length ? 'Juntar exercício em superset' : 'Escolher exercício'}
      </button>
    </div>
  );
}

function CartaoCronometrado(props: {
  bloco: BlocoCronometrado;
  exercicios: Exercicio[];
  controlos: ReactNode;
  aoMudar: (b: BlocoCronometrado) => void;
  aoAdicionar: () => void;
  aoEscolherRonda: (ronda: number | 'todas') => void;
}) {
  const { bloco } = props;
  const f = bloco.formato;
  const mudar = (p: Partial<BlocoCronometrado>) => props.aoMudar({ ...bloco, ...p });
  const mudarItem = (i: number, p: Partial<ItemBloco>) => mudar({ itens: bloco.itens.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const titulo = f === 'intervalos' ? (bloco.trabalhoSeg === 20 && bloco.descansoSeg === 10 ? 'Tabata' : 'Intervalos') : f === 'emom' ? 'EMOM' : f === 'amrap' ? 'AMRAP' : f === 'fortime' ? (bloco.hyrox ? 'Hyrox' : 'For Time') : 'Circuito';
  const rondas = porRonda(bloco) ? itensPorRonda(bloco) : [];
  const mudarRondas = (n: number) => {
    const nb = { ...bloco, rondas: n };
    mudar({ rondas: n, itens: porRonda(bloco) ? itensPorRonda({ ...nb, alternar: true, itens: itensPorRonda(bloco) }) : bloco.itens, alternar: porRonda(bloco) ? true : bloco.alternar });
  };
  // Repete o padrão das primeiras rondas escolhidas (ex.: A, B → A, B, A, B…) nas rondas por escolher.
  const escolhidas = rondas.findIndex((x) => !x.exercicioId);
  const podeRepetir = escolhidas > 0 && rondas.slice(escolhidas).every((x) => !x.exercicioId);
  const nome = (id: string) => (id ? nomeDoExercicio(props.exercicios, id) : 'Escolher exercício');

  return (
    <div className="placa">
      <Cabecalho titulo={bloco.nome?.trim() || titulo} detalhe={resumoFormato(bloco)} controlos={props.controlos} />
      <div className="grelha-campos">
        {f === 'amrap' && <CampoNumero rotulo="Duração (min)" valor={bloco.duracaoSeg} escala={60} aoMudar={(v) => mudar({ duracaoSeg: v ?? 0 })} />}
        {f !== 'amrap' && <CampoNumero rotulo={f === 'emom' ? 'Minutos (rondas)' : 'Rondas'} valor={bloco.rondas} aoMudar={(v) => mudarRondas(Math.min(60, Math.max(1, v ?? 1)))} />}
        {f === 'emom' && <CampoNumero rotulo="A cada (s)" valor={bloco.intervaloSeg} aoMudar={(v) => mudar({ intervaloSeg: Math.max(5, v ?? 60) })} />}
        {f === 'fortime' && <CampoNumero rotulo="Limite (min, opcional)" valor={bloco.duracaoSeg} escala={60} aoMudar={(v) => mudar({ duracaoSeg: v || undefined })} />}
        {f === 'intervalos' && <CampoNumero rotulo="Trabalho (s)" valor={bloco.trabalhoSeg} aoMudar={(v) => mudar({ trabalhoSeg: Math.max(1, v ?? 20) })} />}
        {(f === 'intervalos' || f === 'circuito') && <CampoNumero rotulo={f === 'circuito' ? 'Descanso entre rondas (s)' : 'Descanso (s)'} valor={bloco.descansoSeg} aoMudar={(v) => mudar({ descansoSeg: v ?? 0 })} />}
        {porRonda(bloco) && <CampoNumero rotulo="Séries" valor={bloco.series ?? 1} aoMudar={(v) => mudar({ series: Math.max(1, v ?? 1) })} />}
        {porRonda(bloco) && (bloco.series ?? 1) > 1 && (
          <CampoNumero rotulo="Descanso entre séries (s)" valor={bloco.descansoSeriesSeg} aoMudar={(v) => mudar({ descansoSeriesSeg: v ?? 0 })} />
        )}
      </div>

      {porRonda(bloco) ? (
        <div className="pilha" style={{ gap: 6 }}>
          <span className="lima pequeno">Exercício de cada ronda{(bloco.series ?? 1) > 1 ? ' (igual em todas as séries)' : ''}</span>
          {rondas.map((item, i) => (
            <div key={i} className="ronda">
              <span className="lima num">{i + 1}</span>
              <button className={`escolher ${item.exercicioId ? '' : 'vazio'}`} onClick={() => props.aoEscolherRonda(i)}>{nome(item.exercicioId)}</button>
              {f === 'emom' && (
                <label className="linha lima pequeno" style={{ gap: 4 }}>
                  <input
                    aria-label={`Reps da ronda ${i + 1}`}
                    inputMode="numeric"
                    className="num"
                    value={item.quantidade || ''}
                    onChange={(e) => { const its = itensPorRonda(bloco); its[i] = { ...its[i], quantidade: numero(e.target.value) ?? 0, unidade: 'reps' }; mudar({ itens: its, alternar: true }); }}
                  />
                  reps
                </label>
              )}
            </div>
          ))}
          <div className="linha" style={{ flexWrap: 'wrap', gap: 6 }}>
            <button className="botao" onClick={() => props.aoEscolherRonda('todas')}>Mesmo exercício em todas</button>
            {podeRepetir && (
              <button className="botao" onClick={() => {
                const its = rondas.map((x, i) => (x.exercicioId ? x : { ...rondas[i % escolhidas] }));
                mudar({ itens: its, alternar: true });
              }}>Repetir as {escolhidas} primeiras até ao fim</button>
            )}
          </div>
        </div>
      ) : (
        <>
          {bloco.itens.length > 0 && (
            <div className="grelha-item lima pequeno">
              <span>Exercício</span><span>Qtd.</span><span>Unid.</span><span>kg</span><span />
            </div>
          )}
          {bloco.itens.map((item, i) => (
            <div key={i} className="grelha-item campo">
              <span style={{ color: 'var(--grafite)', fontWeight: 600, fontSize: '0.9375rem' }}>{nomeDoExercicio(props.exercicios, item.exercicioId)}</span>
              <input aria-label={`Quantidade do exercício ${i + 1}`} inputMode="numeric" value={item.quantidade} onChange={(e) => mudarItem(i, { quantidade: numero(e.target.value) ?? 0 })} />
              <select aria-label={`Unidade do exercício ${i + 1}`} value={item.unidade} onChange={(e) => mudarItem(i, { unidade: e.target.value as Unidade })} style={{ padding: '0 4px', fontSize: '0.875rem' }}>
                {Object.entries(NOMES_UNIDADE).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
              </select>
              <input aria-label={`Carga do exercício ${i + 1} em kg`} inputMode="decimal" value={item.kg == null ? '' : String(item.kg).replace('.', ',')} onChange={(e) => mudarItem(i, { kg: numero(e.target.value) })} />
              <button className="botao botao-icone" aria-label={`Remover exercício ${i + 1}`} onClick={() => mudar({ itens: bloco.itens.filter((_, j) => j !== i) })}><IconeLixo /></button>
            </div>
          ))}
          <button className="botao" style={{ alignSelf: 'flex-start' }} onClick={props.aoAdicionar}><IconeMais /> Exercício</button>
        </>
      )}
      <label className="campo">Nome (opcional)
        <input value={bloco.nome ?? ''} placeholder="Ex.: Finisher" onChange={(e) => mudar({ nome: e.target.value })} />
      </label>
    </div>
  );
}

function CartaoLista(props: { bloco: BlocoLista; exercicios: Exercicio[]; controlos: ReactNode; aoMudar: (b: BlocoLista) => void; aoAdicionar: () => void }) {
  const { bloco } = props;
  const mudarItem = (i: number, p: Partial<ItemBloco>) => props.aoMudar({ ...bloco, itens: bloco.itens.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  return (
    <div className="placa">
      <Cabecalho titulo={bloco.nome?.trim() || 'Mobilidade'} detalhe="Vais marcando cada exercício na Sessão." controlos={props.controlos} />
      {bloco.itens.map((item, i) => (
        <div key={i} className="grelha-lista campo">
          <span style={{ color: 'var(--grafite)', fontWeight: 600, fontSize: '0.9375rem' }}>{nomeDoExercicio(props.exercicios, item.exercicioId)}</span>
          <input aria-label={`Quantidade de ${nomeDoExercicio(props.exercicios, item.exercicioId)}`} inputMode="numeric" value={item.quantidade || ''} onChange={(e) => mudarItem(i, { quantidade: numero(e.target.value) ?? 0 })} />
          <select aria-label="Unidade" value={item.unidade === 'reps' ? 'reps' : 's'} onChange={(e) => mudarItem(i, { unidade: e.target.value as Unidade })} style={{ padding: '0 4px', fontSize: '0.875rem' }}>
            <option value="s">s</option>
            <option value="reps">reps</option>
          </select>
          <button className="botao botao-icone" aria-label={`Remover exercício ${i + 1}`} onClick={() => props.aoMudar({ ...bloco, itens: bloco.itens.filter((_, j) => j !== i) })}><IconeLixo /></button>
        </div>
      ))}
      <button className="botao" style={{ alignSelf: 'flex-start' }} onClick={props.aoAdicionar}><IconeMais /> Exercício</button>
      <label className="campo">Nome (opcional)
        <input value={bloco.nome ?? ''} placeholder="Ex.: Aquecimento articular" onChange={(e) => props.aoMudar({ ...bloco, nome: e.target.value })} />
      </label>
    </div>
  );
}

function CartaoCardio(props: { bloco: BlocoCardio; controlos: ReactNode; aoMudar: (b: BlocoCardio) => void }) {
  const { bloco } = props;
  const m = modalidade(bloco.tipo);
  const [distancia, setDistancia] = useState(distanciaParaCampo(bloco.distanciaM, bloco.tipo));
  return (
    <div className="placa">
      <Cabecalho titulo={`Cardio: ${m.nome}`} detalhe="Duração e distância são o objetivo; na Sessão registas o que fizeste." controlos={props.controlos} />
      <div className="grelha-campos">
        <label className="campo">Modalidade
          <select value={bloco.tipo} onChange={(e) => { const tipo = e.target.value as TipoCardio; props.aoMudar({ ...bloco, tipo }); setDistancia(distanciaParaCampo(bloco.distanciaM, tipo)); }}>
            {MODALIDADES.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        </label>
        <CampoNumero rotulo="Duração (min)" valor={bloco.duracaoSeg} escala={60} aoMudar={(v) => props.aoMudar({ ...bloco, duracaoSeg: v || undefined })} />
        {m.distancia && (
          <label className="campo">Distância ({m.distancia}, opcional)
            <input
              inputMode="decimal"
              value={distancia}
              onChange={(e) => { setDistancia(e.target.value); const v = lerDistancia(e.target.value, bloco.tipo); if (v !== null) props.aoMudar({ ...bloco, distanciaM: v }); }}
            />
          </label>
        )}
      </div>
    </div>
  );
}

function CartaoCombate(props: { bloco: BlocoCombate; controlos: ReactNode; aoMudar: (b: BlocoCombate) => void; aoEscolherDrills: () => void }) {
  const { bloco } = props;
  const drills = useLiveQuery(() => db.drills.toArray()) ?? [];
  const mudar = (p: Partial<BlocoCombate>) => props.aoMudar({ ...bloco, ...p });
  const mudarModalidade = (m: ModalidadeCombate) => {
    const x = modalidadeCombate(m);
    mudar({ modalidade: m, tipo: tipoValido(m, bloco.tipo), rondas: x.rondas, rondaSeg: x.rondaSeg, descansoSeg: x.descansoSeg, drills: [] });
  };
  return (
    <div className="placa">
      <Cabecalho titulo={tituloCombate(bloco)} detalhe={`${fmtRondas(bloco)}. Na Sessão tens o temporizador de rondas.`} controlos={props.controlos} />
      <div className="grelha-campos">
        <label className="campo">Modalidade
          <select value={bloco.modalidade} onChange={(e) => mudarModalidade(e.target.value as ModalidadeCombate)}>
            {MODALIDADES_COMBATE.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        </label>
        <label className="campo">Tipo
          <select value={tipoValido(bloco.modalidade, bloco.tipo)} onChange={(e) => mudar({ tipo: e.target.value as TipoCombate })}>
            {tiposDe(bloco.modalidade).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        </label>
        <CampoNumero rotulo="Rondas" valor={bloco.rondas} aoMudar={(v) => mudar({ rondas: Math.min(30, Math.max(1, v ?? 1)) })} />
        <CampoNumero rotulo="Cada ronda (min)" valor={bloco.rondaSeg} escala={60} aoMudar={(v) => mudar({ rondaSeg: Math.max(10, v ?? 180) })} />
        <CampoNumero rotulo="Descanso (s)" valor={bloco.descansoSeg} aoMudar={(v) => mudar({ descansoSeg: Math.max(0, v ?? 0) })} />
      </div>
      {(bloco.drills?.length ?? 0) > 0 && <div className="fichas">{bloco.drills!.map((id) => <span key={id} className="ficha">{nomeDoDrill(drills, id)}</span>)}</div>}
      <button className="botao" style={{ alignSelf: 'flex-start' }} onClick={props.aoEscolherDrills}>{bloco.drills?.length ? 'Mudar Drills' : 'Escolher Drills'}</button>
      <label className="campo">Notas (opcional)
        <input value={bloco.notas ?? ''} placeholder="Ex.: foco no pontapé de trás" onChange={(e) => mudar({ notas: e.target.value })} />
      </label>
    </div>
  );
}
