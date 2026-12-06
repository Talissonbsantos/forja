import { useEffect, useRef, useState } from 'react';
import type { BlocoNaSessao, Exercicio } from '../db';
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
  totaisHyrox,
  totalTrocos,
  trocoAtual,
  trocosDoResultado,
  type EstadoRelogio,
  type Pontuacao,
} from '../circuitos';
import { bip, prepararSom } from '../som';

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

/** Um Bloco cronometrado durante a Sessão: relógio, marcação de rondas ou troços e registo do resultado. */
export function BlocoSessao(props: {
  resultado: BlocoNaSessao;
  exercicios: Exercicio[];
  agora: number;
  melhor: { pontuacao: Pontuacao; data: number } | null;
  anteriores: BlocoNaSessao[];
  aoMudar: (r: BlocoNaSessao) => void;
  aoAdicionarExercicio: () => void;
}) {
  const { resultado: r, agora, exercicios } = props;
  const b = r.plano;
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

  const nome = (id: string) => nomeDoExercicio(exercicios, id);
  const p = pontuacao(r);
  const trocos = b.formato === 'fortime' && r.parciais?.length ? trocosDoResultado(r, props.anteriores) : [];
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
                  {r.inicio == null ? (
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
            Começar {resumoFormato(b)}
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
