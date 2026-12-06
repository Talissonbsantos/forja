import { useEffect, useRef, useState } from 'react';
import { db, novoId, type BlocoCombate, type BlocoCardio, type BlocoCronometrado, type BlocoLista, type BlocoNaSessao, type Exercicio } from '../db';
import { corTempera, fmtRpe, nomeDoExercicio } from '../logica';
import {
  comecar,
  decorrido,
  descansoCircuito,
  fmtItem,
  fmtTempo,
  itemDaRonda,
  nSeries,
  NOMES_UNIDADE,
  lerTempo,
  marcar,
  pausar,
  pontuacao,
  relogio,
  resumoFormato,
  sinal,
  terminar,
  resumoPlano,
  totaisHyrox,
  totalTrocos,
  trocoAtual,
  trocosDoResultado,
  type EstadoRelogio,
  type Pontuacao,
} from '../circuitos';
import { bip, prepararSom } from '../som';
import { distanciaParaCampo, fmtDistancia, lerDistancia, modalidade } from '../cardio';
import { combateDoBloco, duracaoPrevistaSeg as duracaoPrevistaRondas, estadoTemporizador, fecharTemporizador, nomeDoDrill } from '../combate';
import { useLiveQuery } from 'dexie-react-hooks';
import { RelogioRondas, useSinaisRondas } from './RelogioRondas';

const ESCALA = [6, 7, 8, 8.5, 9, 10];
const NOMES_FASE = { parado: '', preparar: 'Prepara', trabalho: 'Trabalho', descanso: 'Descanso', fim: 'Fim' };
const A_SUBIR = { circuito: 'Tempo', fortime: 'Tempo' } as Record<string, string>;

function Passador(props: { rotulo: string; valor: number; aoMudar: (v: number) => void }) {
  return (
    <div className="pilha" style={{ gap: 4 }}>
      <span className="lima pequeno">{props.rotulo}</span>
      <div className="passador">
        <button aria-label={`Menos: ${props.rotulo}`} onClick={() => props.aoMudar(Math.max(0, props.valor - 1))}>−</button>
        <span className="valor" aria-live="polite">{props.valor}</span>
        <button aria-label={`Mais: ${props.rotulo}`} onClick={() => props.aoMudar(props.valor + 1)}>+</button>
      </div>
    </div>
  );
}

type PropsBloco = {
  resultado: BlocoNaSessao;
  exercicios: Exercicio[];
  agora: number;
  melhor: { pontuacao: Pontuacao; data: number } | null;
  anteriores: BlocoNaSessao[];
  aoMudar: (r: BlocoNaSessao) => void;
  aoAdicionarExercicio: () => void;
};

/** Um Bloco com resultado próprio durante a Sessão. */
export function BlocoSessao(props: PropsBloco) {
  const p = props.resultado.plano;
  if (p.formato === 'lista') return <ListaSessao {...props} plano={p} />;
  if (p.formato === 'cardio') return <CardioSessao {...props} plano={p} />;
  if (p.formato === 'combate') return <CombateSessao {...props} plano={p} />;
  return <CronometradoSessao {...props} plano={p} />;
}

/** Bloco cronometrado: relógio, marcação de rondas ou troços e registo do resultado. */
function CronometradoSessao(props: {
  plano: BlocoCronometrado;
  resultado: BlocoNaSessao;
  exercicios: Exercicio[];
  agora: number;
  melhor: { pontuacao: Pontuacao; data: number } | null;
  anteriores: BlocoNaSessao[];
  aoMudar: (r: BlocoNaSessao) => void;
  aoAdicionarExercicio: () => void;
}) {
  const { resultado: r, agora, exercicios } = props;
  const b = props.plano;
  const t = decorrido(r, agora);
  const estado = r.fim != null ? relogio(b, null) : relogio(b, t);
  const descanso = t != null && t >= 0 ? descansoCircuito(r, t) : 0;
  const troco = trocoAtual(r);
  const pausado = r.pausadoEm != null;
  const aCorrer = r.inicio != null && r.fim == null;
  const [tempoTexto, setTempoTexto] = useState<string | null>(null);
  const trocoRef = useRef<HTMLDivElement>(null);
  const nParciais = r.parciais?.length ?? 0;
  useEffect(() => {
    trocoRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [nParciais]);

  // Sons nas mudanças de fase e na contagem final.
  const antes = useRef<EstadoRelogio>(estado);
  const descansoAntes = useRef(descanso);
  useEffect(() => {
    const s = sinal(antes.current, estado);
    if (s && !pausado) bip(s);
    if (descansoAntes.current > 0 && descanso === 0 && r.fim == null) bip('fim');
    else if (descanso !== descansoAntes.current && descanso >= 1 && descanso <= 3) bip('curto');
    antes.current = estado;
    descansoAntes.current = descanso;
  });

  // O relógio chegou ao fim (AMRAP, EMOM, Intervalos ou limite do For Time).
  useEffect(() => {
    if (estado.fase === 'fim' && r.fim == null) props.aoMudar(terminar(r, agora, true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.fase, r.fim]);

  const nome = (id: string) => (id ? nomeDoExercicio(exercicios, id) : 'Livre');
  const p = pontuacao(r);
  const trocos = b.formato === 'fortime' && r.parciais?.length ? trocosDoResultado(r, props.anteriores) : [];
  const porRonda = (b.formato === 'intervalos' || b.formato === 'emom') && !!b.alternar;
  const series = nSeries(b);
  const prefixoSerie = series > 1 ? `Série ${estado.serie} de ${series}, ` : '';
  // Exercício desta ronda (ou da próxima, durante o descanso) quando o Bloco alterna exercícios.
  const proximaRonda = estado.fase === 'descanso' ? (estado.entreSeries ? 1 : estado.ronda + 1) : estado.ronda;
  const iRonda = aCorrer && estado.fase !== 'fim' ? itemDaRonda(b, estado.fase === 'preparar' ? 1 : proximaRonda) : null;
  const textoItem = iRonda != null ? `${estado.fase === 'trabalho' ? 'Agora' : 'A seguir'}: ${fmtItem(b.itens[iRonda], nome(b.itens[iRonda].exercicioId))}` : '';
  const ronda =
    b.formato === 'emom' || b.formato === 'intervalos' ? (estado.entreSeries ? `Descanso entre séries, a seguir série ${estado.serie + 1} de ${series}` : `${prefixoSerie}ronda ${estado.ronda} de ${b.rondas}`) :
    b.formato === 'amrap' ? `${r.rondas ?? 0} rondas feitas` :
    b.formato === 'circuito' ? `Ronda ${Math.min(b.rondas, (r.rondas ?? 0) + 1)} de ${b.rondas}` :
    troco && b.rondas > 1 ? `Ronda ${troco.ronda} de ${b.rondas}` : troco ? `Troço ${(r.parciais?.length ?? 0) + 1} de ${totalTrocos(b)}` : '';

  const mudar = (x: Partial<BlocoNaSessao>) => props.aoMudar({ ...r, ...x });

  return (
    <>
      <div className="sessao-series">
        <div className="linha entre lima" style={{ fontSize: '0.9375rem' }}>
          <span>{resumoFormato(b)}</span>
          {props.melhor && <span>Melhor: <strong className="num" style={{ color: 'var(--grafite)' }}>{props.melhor.pontuacao.texto}</strong></span>}
        </div>

        {aCorrer && (
          <div className={`relogio ${estado.fase === 'descanso' || descanso ? 'descanso-fase' : ''}`} role="timer" aria-live="off">
            <span className="fase">{pausado ? 'Em pausa' : descanso ? 'Descanso' : estado.fase === 'trabalho' && A_SUBIR[b.formato] ? A_SUBIR[b.formato] : NOMES_FASE[estado.fase]}</span>
            <span className="mostrador">{fmtTempo(descanso || estado.mostrador)}</span>
            {textoItem && <span style={{ fontSize: '1.25rem', fontWeight: 700, textAlign: 'center' }}>{textoItem}</span>}
            <span className="lima" style={{ fontWeight: 600, textAlign: 'center' }}>{descanso ? `Ronda ${(r.rondas ?? 0) + 1} a seguir, total ${fmtTempo((t ?? 0) / 1000)}` : estado.fase === 'preparar' ? resumoFormato(b) : ronda.charAt(0).toUpperCase() + ronda.slice(1)}</span>
          </div>
        )}
        {aCorrer && estado.fase !== 'preparar' && (estado.decrescente || b.duracaoSeg) && (
          <div className="progresso-descanso"><div style={{ width: `${Math.min(100, estado.progresso * 100)}%` }} /></div>
        )}

        {r.fim != null && p && (
          <div className="placa" style={{ gap: 4, alignItems: 'center' }}>
            <span className="lima pequeno">Resultado</span>
            <span className="num" style={{ fontSize: p.texto.length > 12 ? '1.5rem' : '2.25rem', fontWeight: 800, textAlign: 'center' }}>{p.texto}</span>
            {props.melhor && (
              <span className="lima pequeno">
                {(p.menorMelhor ? p.valor < props.melhor.pontuacao.valor : p.valor > props.melhor.pontuacao.valor) ? 'Melhor resultado de sempre neste Bloco.' : `O teu melhor é ${props.melhor.pontuacao.texto}.`}
              </span>
            )}
          </div>
        )}

        {trocos.length > 0 && r.fim != null ? (
          <div className="pilha" style={{ gap: 6 }}>
            {b.hyrox && (() => {
              const tot = totaisHyrox(trocos);
              return (
                <div className="linha" style={{ gap: 24 }}>
                  <div className="pilha" style={{ gap: 0 }}><span className="num" style={{ fontSize: '1.5rem', fontWeight: 800 }}>{fmtTempo(tot.corrida)}</span><span className="lima pequeno">Corrida</span></div>
                  <div className="pilha" style={{ gap: 0 }}><span className="num" style={{ fontSize: '1.5rem', fontWeight: 800 }}>{fmtTempo(tot.estacoes)}</span><span className="lima pequeno">Estações e transições</span></div>
                </div>
              );
            })()}
            <table className="trocos">
              <tbody>
                {trocos.map((x, i) => (
                  <tr key={i}>
                    <td>{fmtItem(b.itens[i % b.itens.length], nome(x.exercicioId))}</td>
                    <td className="num">
                      {fmtTempo(x.seg)}
                      {x.melhor != null && <span className="lima" style={{ fontWeight: 400 }}> ({x.seg <= x.melhor ? 'melhor' : `+${Math.round(x.seg - x.melhor)} s`})</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="itens-bloco">
            {b.itens.map((item, i) => {
              const atual = (aCorrer && troco?.item === i && b.formato === 'fortime') || iRonda === i;
              const feitoNaRonda = b.formato === 'fortime' && troco && i < troco.item;
              const parcial = b.formato === 'fortime' && b.rondas === 1 ? r.parciais?.[i] : undefined;
              return (
                <div key={i} ref={atual ? trocoRef : undefined} className={`item-bloco ${atual ? 'atual' : ''} ${feitoNaRonda || (b.formato === 'fortime' && !troco && r.fim != null) ? 'feito' : ''}`}>
                  {porRonda ? (
                    <span><span className="lima num" style={{ marginRight: 10 }}>{i + 1}</span>{fmtItem(item, nome(item.exercicioId))}</span>
                  ) : r.inicio == null ? (
                    <>
                      <span>{nome(item.exercicioId)}{item.kg ? ` (${String(item.kg).replace('.', ',')} kg)` : ''}</span>
                      <label className="linha lima pequeno" style={{ gap: 4 }}>
                        <input
                          aria-label={`Quantidade de ${nome(item.exercicioId)}`}
                          inputMode="numeric"
                          className="num"
                          style={{ width: '4.5em', minHeight: 40, borderRadius: 10, border: '2px solid var(--aco-linha)', background: 'var(--aco)', textAlign: 'center', fontWeight: 700 }}
                          value={item.quantidade}
                          onChange={(e) => { const v = Number(e.target.value); if (!Number.isNaN(v)) mudar({ plano: { ...b, itens: b.itens.map((x, j) => (j === i ? { ...x, quantidade: v } : x)) } }); }}
                        />
                        {NOMES_UNIDADE[item.unidade]}
                      </label>
                    </>
                  ) : (
                    <span>{fmtItem(item, nome(item.exercicioId))}</span>
                  )}
                  {parcial != null && <span className="num lima pequeno">{fmtTempo(parcial / 1000)}</span>}
                </div>
              );
            })}
            {!b.itens.length && <p className="lima">Este Bloco não tem exercícios. Podes usar só o relógio.</p>}
            {r.inicio == null && (
              <button className="botao botao-texto" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={props.aoAdicionarExercicio}>Adicionar exercício ao Bloco</button>
            )}
          </div>
        )}
        {r.fim != null && (
          <>
            <label className="campo">Notas
              <input value={r.notas ?? ''} placeholder="Ex.: wall balls partidas em 25" onChange={(e) => mudar({ notas: e.target.value })} />
            </label>
            <button className="botao botao-texto" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => props.aoMudar({ plano: r.plano, depoisDe: r.depoisDe })}>Repetir este Bloco do início</button>
          </>
        )}
      </div>

      <div className="controlos">
        {r.inicio == null && (
          <button className="botao botao-principal" onClick={() => { prepararSom(); props.aoMudar(comecar(r, Date.now())); }}>
            Começar
          </button>
        )}

        {aCorrer && (
          <>
            {(b.formato === 'amrap' || b.formato === 'circuito') && (
              <button className="botao botao-principal" disabled={estado.fase === 'preparar' || pausado} onClick={() => props.aoMudar(marcar(r, Date.now()))}>
                Ronda feita
              </button>
            )}
            {b.formato === 'fortime' && troco && (
              <button className="botao botao-principal" disabled={estado.fase === 'preparar' || pausado} onClick={() => props.aoMudar(marcar(r, Date.now()))}>
                Feito: {nome(b.itens[troco.item].exercicioId)}
              </button>
            )}
            <div className="linha">
              <button className="botao" style={{ flex: 1, background: 'var(--aco)' }} onClick={() => props.aoMudar(pausar(r, Date.now()))}>{pausado ? 'Retomar' : 'Pausar'}</button>
              <button className="botao" style={{ flex: 1, background: 'var(--aco)' }} onClick={() => props.aoMudar(terminar(r, Date.now()))}>Terminar Bloco</button>
            </div>
          </>
        )}

        {r.fim != null && (
          <>
            {(b.formato !== 'fortime' || (!r.terminado && (b.rondas > 1 || b.itens.length <= 1))) && (
              <div className="ajustes">
                <Passador rotulo="Rondas completas" valor={r.rondas ?? 0} aoMudar={(v) => mudar({ rondas: v })} />
                {(b.formato === 'amrap' || (b.formato === 'fortime' && !r.terminado)) && (
                  <Passador rotulo="Reps a mais" valor={r.repsExtra ?? 0} aoMudar={(v) => mudar({ repsExtra: v })} />
                )}
              </div>
            )}
            {b.formato === 'fortime' && !r.terminado && b.rondas === 1 && b.itens.length > 1 && (
              <div className="ajustes">
                <Passador rotulo="Reps a mais no troço" valor={r.repsExtra ?? 0} aoMudar={(v) => mudar({ repsExtra: v })} />
              </div>
            )}
            {(b.formato === 'circuito' || (b.formato === 'fortime' && r.terminado)) && (
              <label className="campo">Tempo (m:ss)
                <input
                  inputMode="numeric"
                  value={tempoTexto ?? fmtTempo(r.tempoSeg ?? 0)}
                  onChange={(e) => setTempoTexto(e.target.value)}
                  onBlur={() => { const v = tempoTexto == null ? null : lerTempo(tempoTexto); if (v != null) mudar({ tempoSeg: v }); setTempoTexto(null); }}
                />
              </label>
            )}
            <div className="escala-rpe" role="group" aria-label="RPE do Bloco (opcional)">
              {ESCALA.map((v) => {
                const cor = corTempera(v)!;
                const on = r.rpe === v;
                return (
                  <button key={v} aria-pressed={on} aria-label={`RPE ${fmtRpe(v)}`} onClick={() => mudar({ rpe: on ? undefined : v })} style={on ? { background: cor.fundo, color: cor.texto } : undefined}>
                    {fmtRpe(v)}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </>
  );
}

/** Mobilidade: marca cada exercício como feito; o Bloco fica feito quando estão todos. */
function ListaSessao(props: PropsBloco & { plano: BlocoLista }) {
  const { resultado: r, plano: b } = props;
  const feitos = b.itens.map((_, i) => !!r.feitos?.[i]);
  const marcarItem = (i: number) => {
    const novos = feitos.map((f, j) => (j === i ? !f : f));
    const todos = novos.length > 0 && novos.every(Boolean);
    props.aoMudar({ ...r, feitos: novos, inicio: r.inicio ?? Date.now(), fim: todos ? r.fim ?? Date.now() : undefined });
  };
  const nFeitos = feitos.filter(Boolean).length;
  return (
    <>
      <div className="sessao-series">
        <span className="lima" style={{ fontSize: '0.9375rem' }}>{nFeitos} de {b.itens.length} feitos</span>
        {b.itens.map((item, i) => (
          <button key={i} className={`item-lista ${feitos[i] ? 'feito' : ''}`} aria-pressed={feitos[i]} onClick={() => marcarItem(i)}>
            <span className="marca">{feitos[i] ? '✓' : ''}</span>
            <span>{fmtItem(item, nomeDoExercicio(props.exercicios, item.exercicioId))}</span>
          </button>
        ))}
        {!b.itens.length && <p className="lima">Esta lista não tem exercícios.</p>}
        <button className="botao botao-texto" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={props.aoAdicionarExercicio}>Adicionar exercício à lista</button>
      </div>
      <div className="controlos">
        {r.fim == null ? (
          <button className="botao botao-principal" onClick={() => props.aoMudar({ ...r, feitos: b.itens.map(() => true), inicio: r.inicio ?? Date.now(), fim: Date.now() })}>
            Marcar tudo como feito
          </button>
        ) : (
          <div className="aviso" style={{ textAlign: 'center', fontWeight: 600 }}>Feito. Passa ao seguinte com a seta ›</div>
        )}
      </div>
    </>
  );
}

/** Cardio dentro do dia: cronómetro opcional, duração e distância; guarda também no registo de cardio. */
function CardioSessao(props: PropsBloco & { plano: BlocoCardio }) {
  const { resultado: r, plano: b, agora } = props;
  const m = modalidade(b.tipo);
  const t = decorrido(r, agora);
  const aCorrer = r.inicio != null && r.fim == null && r.cardioId == null;
  const [duracao, setDuracao] = useState<string | null>(null);
  const [distancia, setDistancia] = useState<string | null>(null);
  const duracaoSeg = r.duracaoSeg ?? (r.fim != null && t != null ? Math.round(t / 1000) : b.duracaoSeg);
  const distanciaM = r.distanciaM ?? b.distanciaM;

  const guardar = async () => {
    const seg = duracao != null ? lerTempo(duracao) : duracaoSeg;
    const dist = distancia != null ? lerDistancia(distancia, b.tipo) : distanciaM;
    if (!seg) return;
    const id = r.cardioId ?? novoId();
    await db.cardio.put({ id, tipo: b.tipo, data: r.inicio ?? Date.now() - seg * 1000, duracaoSeg: seg, distanciaM: dist ?? undefined, rpe: r.rpe, notas: r.notas });
    props.aoMudar({ ...r, duracaoSeg: seg, distanciaM: dist ?? undefined, cardioId: id, fim: r.fim ?? Date.now(), inicio: r.inicio ?? Date.now() - seg * 1000 });
    setDuracao(null);
    setDistancia(null);
  };

  return (
    <>
      <div className="sessao-series">
        <span className="lima" style={{ fontSize: '0.9375rem' }}>Objetivo: {resumoPlano(b)}</span>
        {aCorrer && (
          <div className="relogio" role="timer">
            <span className="fase">{r.pausadoEm != null ? 'Em pausa' : m.nome}</span>
            <span className="mostrador">{fmtTempo(Math.max(0, (t ?? 0) / 1000))}</span>
            {b.duracaoSeg && <span className="lima" style={{ fontWeight: 600 }}>Faltam {fmtTempo(Math.max(0, b.duracaoSeg - (t ?? 0) / 1000))}</span>}
          </div>
        )}
        {r.cardioId && (
          <div className="placa" style={{ gap: 4, alignItems: 'center' }}>
            <span className="lima pequeno">Registado no Cardio</span>
            <span className="num" style={{ fontSize: '2rem', fontWeight: 800 }}>{fmtTempo(r.duracaoSeg ?? 0)}{r.distanciaM ? `, ${fmtDistancia(r.distanciaM, b.tipo)}` : ''}</span>
          </div>
        )}
        {(r.fim != null || r.inicio == null) && (
          <div className="grelha-campos">
            <label className="campo">Duração (m:ss)
              <input inputMode="numeric" value={duracao ?? (duracaoSeg ? fmtTempo(duracaoSeg) : '')} onChange={(e) => setDuracao(e.target.value)} />
            </label>
            {m.distancia && (
              <label className="campo">Distância ({m.distancia})
                <input inputMode="decimal" value={distancia ?? distanciaParaCampo(distanciaM, b.tipo)} onChange={(e) => setDistancia(e.target.value)} />
              </label>
            )}
          </div>
        )}
        {r.fim != null && (
          <div className="escala-rpe" role="group" aria-label="RPE (opcional)">
            {ESCALA.map((v) => {
              const cor = corTempera(v)!;
              const on = r.rpe === v;
              return (
                <button key={v} aria-pressed={on} aria-label={`RPE ${fmtRpe(v)}`} onClick={() => props.aoMudar({ ...r, rpe: on ? undefined : v })} style={on ? { background: cor.fundo, color: cor.texto } : undefined}>
                  {fmtRpe(v)}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="controlos">
        {r.inicio == null && (
          <div className="linha">
            <button className="botao" style={{ flex: 1, background: 'var(--aco)' }} onClick={guardar}>Registar sem cronómetro</button>
            <button className="botao botao-principal" style={{ flex: 1 }} onClick={() => { prepararSom(); props.aoMudar({ ...r, inicio: Date.now(), pausaMs: 0 }); }}>Começar</button>
          </div>
        )}
        {aCorrer && (
          <div className="linha">
            <button className="botao" style={{ flex: 1, background: 'var(--aco)' }} onClick={() => props.aoMudar(pausar(r, Date.now()))}>{r.pausadoEm != null ? 'Retomar' : 'Pausar'}</button>
            <button className="botao botao-principal" style={{ flex: 1 }} onClick={() => props.aoMudar(terminar(r, Date.now()))}>Parar</button>
          </div>
        )}
        {r.fim != null && (
          <button className="botao botao-principal" onClick={guardar}>{r.cardioId ? 'Guardar alterações' : 'Guardar no Cardio'}</button>
        )}
      </div>
    </>
  );
}

/** Rondas de combate dentro do dia: temporizador com bips; no fim guarda também no registo de combate. */
function CombateSessao(props: PropsBloco & { plano: BlocoCombate }) {
  const { resultado: r, plano: b, agora } = props;
  const drills = useLiveQuery(() => db.drills.toArray()) ?? [];
  const aCorrer = r.inicio != null && r.fim == null;
  const pausado = r.pausadoEm != null;
  const { estado } = estadoTemporizador(r, b, agora);
  const [duracao, setDuracao] = useState<string | null>(null);
  useSinaisRondas(estado, b.rondaSeg, pausado);

  // Depois de registado, cada alteração (rondas, duração, RPE, notas) atualiza também o registo de combate.
  const atualizar = (x: BlocoNaSessao) => {
    props.aoMudar(x);
    if (x.combateId) db.combate.put(combateDoBloco(x, b, x.combateId, Date.now()));
  };

  const registar = (x: BlocoNaSessao) => atualizar({ ...x, fim: x.fim ?? Date.now(), combateId: x.combateId ?? novoId() });

  const fechar = (porTempo: boolean) => {
    const f = fecharTemporizador(r, b, Date.now(), porTempo);
    registar({ ...r, fim: f.fim, pausadoEm: undefined, rondas: f.rondas, duracaoSeg: f.duracaoSeg });
  };

  // A última ronda acabou.
  useEffect(() => {
    if (estado.fase === 'fim' && aCorrer) fechar(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.fase, aCorrer]);

  return (
    <>
      <div className="sessao-series" style={{ gap: 10 }}>
        <span className="lima" style={{ fontSize: '0.9375rem' }}>{resumoPlano(b)}</span>
        {aCorrer && <RelogioRondas estado={estado} cfg={b} pausado={pausado} />}
        {r.fim != null && (
          <div className="placa" style={{ gap: 4, alignItems: 'center' }}>
            <span className="lima pequeno">Feito</span>
            <span className="num" style={{ fontSize: '2rem', fontWeight: 800 }}>{r.rondas ?? 0} {r.rondas === 1 ? 'ronda' : 'rondas'}, {fmtTempo(r.duracaoSeg ?? 0)}</span>
          </div>
        )}
        {(b.drills?.length ?? 0) > 0 && (
          <div className="pilha" style={{ gap: 4 }}>
            <span className="lima pequeno">Drills</span>
            <div className="fichas">{b.drills!.map((id) => <span key={id} className="ficha">{nomeDoDrill(drills, id)}</span>)}</div>
          </div>
        )}
        {b.notas && <span className="lima pequeno">{b.notas}</span>}
        {r.fim != null && (
          <>
            <div className="grelha-campos">
              <Passador rotulo="Rondas feitas" valor={r.rondas ?? 0} aoMudar={(v) => atualizar({ ...r, rondas: v })} />
              <label className="campo">Duração (m:ss)
                <input inputMode="numeric" value={duracao ?? fmtTempo(r.duracaoSeg ?? 0)} onChange={(e) => setDuracao(e.target.value)}
                  onBlur={() => { const v = duracao == null ? null : lerTempo(duracao); if (v != null) atualizar({ ...r, duracaoSeg: v }); setDuracao(null); }} />
              </label>
            </div>
            <div className="escala-rpe" role="group" aria-label="RPE (opcional)">
              {ESCALA.map((v) => {
                const cor = corTempera(v)!;
                const on = r.rpe === v;
                return (
                  <button key={v} aria-pressed={on} aria-label={`RPE ${fmtRpe(v)}`} onClick={() => atualizar({ ...r, rpe: on ? undefined : v })} style={on ? { background: cor.fundo, color: cor.texto } : undefined}>
                    {fmtRpe(v)}
                  </button>
                );
              })}
            </div>
            <label className="campo">Notas
              <input value={r.notas ?? ''} placeholder="Ex.: parceiro, o que trabalhar a seguir" onChange={(e) => atualizar({ ...r, notas: e.target.value })} />
            </label>
          </>
        )}
      </div>
      <div className="controlos">
        {r.inicio == null && (
          <div className="linha">
            <button className="botao" style={{ flex: 1, background: 'var(--aco)' }} onClick={() => registar({ ...r, inicio: Date.now(), rondas: b.rondas, duracaoSeg: duracaoPrevistaRondas(b) })}>Registar sem temporizador</button>
            <button className="botao botao-principal" style={{ flex: 1 }} onClick={() => { prepararSom(); props.aoMudar(comecar(r, Date.now())); }}>Começar</button>
          </div>
        )}
        {aCorrer && (
          <div className="linha">
            <button className="botao" style={{ flex: 1, background: 'var(--aco)' }} onClick={() => props.aoMudar(pausar(r, Date.now()))}>{pausado ? 'Retomar' : 'Pausar'}</button>
            <button className="botao" style={{ flex: 1, background: 'var(--aco)' }} onClick={() => fechar(false)}>Terminar</button>
          </div>
        )}
        {r.fim != null && (
          <div className="aviso" style={{ textAlign: 'center', fontWeight: 600 }}>Registado no Combate. Passa ao seguinte com a seta ›</div>
        )}
      </div>
    </>
  );
}
