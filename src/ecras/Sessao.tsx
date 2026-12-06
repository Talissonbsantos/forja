import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFINICOES_PADRAO, type BlocoNaSessao, type FormatoCronometrado, type Serie, type Sessao, type TipoSerie } from '../db';
import { PARTES, parteDe, DESCRICAO_FORMATO, limparSessao, melhorAnterior, NOMES_FORMATO, nomeDoBloco, novoBloco, passosDaSessao, resultadosAnteriores, temRegisto, unidadePadrao } from '../circuitos';
import { BlocoSessao } from './BlocoSessao';
import { corTempera, duracao, fmtAlvo, fmtKg, fmtRpe, nomeDoExercicio, proposta, ultimaVez } from '../logica';
import { historicoExercicio, sugerirProgressao } from '../progresso';
import { EscolherExercicio } from './EscolherExercicio';
import { NOMES_TIPO } from './EditorRotina';
import { prepararSom, bip } from '../som';
import { IconeBaixo, IconeMais, IconeSeguinte, IconeVoltar } from '../Icones';

const ESCALA = [6, 7, 8, 8.5, 9, 10];
const CURTOS: Record<TipoSerie, string> = { aquecimento: 'Aquec.', normal: 'Normal', drop: 'Drop set', falha: 'Falha' };
const largura = (t: string) => `${Math.max(1, t.length) * 0.78 + 0.1}em`;

/** Mantém o ecrã ligado durante a Sessão, quando o iPhone o permite. */
export function useEcraLigado() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const pedir = async () => {
      try {
        lock = (await (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<typeof lock> } }).wakeLock?.request('screen')) ?? null;
      } catch {
        lock = null;
      }
    };
    const aoVoltar = () => document.visibilityState === 'visible' && pedir();
    pedir();
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      document.removeEventListener('visibilitychange', aoVoltar);
      lock?.release().catch(() => {});
    };
  }, []);
}

export function useAgora(ativo: boolean) {
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => {
    if (!ativo) return;
    const t = setInterval(() => setAgora(Date.now()), 250);
    return () => clearInterval(t);
  }, [ativo]);
  return agora;
}

export function EcraSessao(props: { sessao: Sessao; aoMinimizar: () => void; aoTerminar: (id: string) => void }) {
  const { sessao } = props;
  const exercicios = useLiveQuery(() => db.exercicios.toArray());
  const historico = useLiveQuery(() => db.sessoes.toArray());
  const definicoes = useLiveQuery(() => db.definicoes.get('definicoes')) ?? DEFINICOES_PADRAO;

  const passos = passosDaSessao(sessao);
  const [indice, setIndice] = useState(() =>
    Math.max(0, passos.findIndex((p) => (p.tipo === 'bloco' ? sessao.blocos![p.i].fim == null : (() => { const e = sessao.exercicios[p.i]; return !e.alvo || e.series.length < e.alvo.length; })()))),
  );
  const [escolherBloco, setEscolherBloco] = useState<number | null>(null);
  const [novoFormato, setNovoFormato] = useState(false);
  const [kg, setKg] = useState(20);
  const [reps, setReps] = useState(8);
  const [rpe, setRpe] = useState<number | undefined>(undefined);
  const [tipo, setTipo] = useState<TipoSerie>('normal');
  const [editando, setEditando] = useState<number | null>(null);
  const [escolher, setEscolher] = useState(false);
  const [terminar, setTerminar] = useState(false);
  const [descansoAte, setDescansoAte] = useState<number | null>(null);
  const [nova, setNova] = useState<number | null>(null);
  const tocou = useRef(false);
  const fimLista = useRef<HTMLDivElement>(null);

  useEcraLigado();
  const agora = useAgora(true);

  const passo = passos[Math.min(indice, passos.length - 1)];
  const ie = passo?.tipo === 'exercicio' ? passo.i : -1;
  const atual = ie >= 0 ? sessao.exercicios[ie] : undefined;
  const blocoAtual = passo?.tipo === 'bloco' ? sessao.blocos![passo.i] : undefined;
  const parteDoPasso = (p: (typeof passos)[number]) => parteDe(p.tipo === 'bloco' ? sessao.blocos![p.i].plano : sessao.exercicios[p.i]);
  const parteAtual = passo ? parteDoPasso(passo) : 'principal';
  const partesNaSessao = new Set(passos.map(parteDoPasso)).size;
  const exercicio = exercicios?.find((e) => e.id === atual?.exercicioId);
  const anterior = atual && historico ? ultimaVez(historico, atual.exercicioId, sessao.id) : null;
  const salto = (exercicio && definicoes.saltos[exercicio.equipamento]) || 2.5;
  const nFeitas = atual?.series.length ?? 0;
  const alvoAtual = atual?.alvo?.[nFeitas];
  const sugestao = atual && historico && editando == null
    ? sugerirProgressao({
        alvo: alvoAtual,
        feitasHoje: atual.series,
        ultimaVez: anterior?.series ?? null,
        historico: historicoExercicio(historico.filter((x) => x.id !== sessao.id), atual.exercicioId),
        salto,
      })
    : null;
  const sugestaoAplicada = sugestao != null && kg === sugestao.kg && reps === sugestao.reps;

  // Propor valores quando muda o exercício ou depois de registar.
  useEffect(() => {
    if (!atual || editando != null) return;
    const p = proposta(atual, anterior);
    setKg(p.kg);
    setReps(alvoAtual && !atual.series.length && !anterior ? alvoAtual.repsMax : p.reps);
    setTipo(alvoAtual?.tipo ?? 'normal');
    setRpe(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indice, nFeitas, atual?.exercicioId, anterior?.data, editando]);

  // Mostrar sempre a próxima Série a registar.
  useEffect(() => {
    fimLista.current?.scrollIntoView({ block: 'nearest' });
  }, [nFeitas, indice]);

  // Som no fim do descanso.
  const restante = descansoAte ? Math.ceil((descansoAte - agora) / 1000) : 0;
  useEffect(() => {
    if (descansoAte && restante <= 0 && !tocou.current) {
      tocou.current = true;
      bip('fim');
      setDescansoAte(null);
    }
  }, [restante, descansoAte]);

  if (!exercicios || !historico) return null;

  const guardar = (s: Sessao) => db.sessoes.put(s);

  const registar = async () => {
    prepararSom();
    const s = structuredClone(sessao);
    const serie: Serie = { tipo, kg, reps, rpe, feitaEm: Date.now() };
    if (editando != null) {
      s.exercicios[ie].series[editando] = { ...serie, feitaEm: s.exercicios[ie].series[editando].feitaEm };
      setEditando(null);
    } else {
      s.exercicios[ie].series.push(serie);
      setNova(s.exercicios[ie].series.length - 1);
      if (definicoes.temporizador && tipo !== 'aquecimento') {
        tocou.current = false;
        setDescansoAte(Date.now() + (atual!.descansoSeg || definicoes.descansoPadraoSeg) * 1000);
      }
    }
    await guardar(s);
  };

  const apagarSerie = async () => {
    if (editando == null) return;
    const s = structuredClone(sessao);
    s.exercicios[ie].series.splice(editando, 1);
    setEditando(null);
    await guardar(s);
  };

  const editar = (i: number) => {
    const x = atual!.series[i];
    setEditando(i);
    setKg(x.kg);
    setReps(x.reps);
    setRpe(x.rpe);
    setTipo(x.tipo);
  };

  const fechar = async () => {
    if (!temRegisto(sessao)) {
      await db.sessoes.delete(sessao.id);
      return;
    }
    await guardar({ ...limparSessao(sessao), fim: Date.now() });
    props.aoTerminar(sessao.id);
  };

  const mudarBloco = (i: number, r: BlocoNaSessao) => {
    const s = structuredClone(sessao);
    s.blocos![i] = r;
    return guardar(s);
  };

  if (escolherBloco != null) {
    return (
      <EscolherExercicio
        aoFechar={() => setEscolherBloco(null)}
        aoEscolher={async (e) => {
          const s = structuredClone(sessao);
          const unidade = unidadePadrao(e);
          const plano = s.blocos![escolherBloco].plano;
          if ('itens' in plano) plano.itens.push({ exercicioId: e.id, unidade, quantidade: unidade === 'm' ? 500 : unidade === 's' ? 30 : 10 });
          await guardar(s);
          setEscolherBloco(null);
        }}
      />
    );
  }

  if (escolher) {
    return (
      <EscolherExercicio
        aoFechar={() => setEscolher(false)}
        aoEscolher={async (e) => {
          const s = structuredClone(sessao);
          s.exercicios.push({ exercicioId: e.id, descansoSeg: definicoes.descansoPadraoSeg, series: [] });
          await guardar(s);
          setIndice(passosDaSessao(s).length - 1);
          setEditando(null);
          setEscolher(false);
        }}
      />
    );
  }

  const ultimaTexto = anterior
    ? anterior.series.filter((x) => x.tipo !== 'aquecimento').map((x) => `${fmtKg(x.kg)} × ${x.reps}${x.rpe != null ? ` @ ${fmtRpe(x.rpe)}` : ''}`).join(', ')
    : null;

  return (
    <div className="sessao">
      <div className="sessao-topo">
        <div className="linha entre">
          <button className="botao botao-icone" aria-label="Minimizar Sessão" onClick={props.aoMinimizar}><IconeBaixo /></button>
          <span className="lima" style={{ fontSize: '0.9375rem', fontWeight: 500 }}>{sessao.nome}, há {duracao(sessao.inicio, agora)}</span>
          <button className="botao botao-texto" style={{ padding: '0 8px' }} onClick={() => setTerminar(true)}>Terminar</button>
        </div>

        {terminar && (
          <div className="aviso pilha">
            <span>
              {temRegisto(sessao)
                ? 'Terminar a Sessão? Os exercícios sem Séries e os Blocos por começar não ficam guardados.'
                : 'Ainda não registaste nada. Terminar descarta esta Sessão.'}
            </span>
            <div className="linha">
              <button className="botao" style={{ flex: 1 }} onClick={() => setTerminar(false)}>Continuar a treinar</button>
              <button className="botao" style={{ flex: 1, background: 'var(--grafite)', color: 'var(--aco)' }} onClick={fechar}>Terminar Sessão</button>
            </div>
          </div>
        )}

        {passo ? (
          <>
            {partesNaSessao > 1 && <span className="etiqueta-parte" style={{ marginTop: 8 }}>{PARTES.find((x) => x.id === parteAtual)?.nome}</span>}
            <div className="linha entre" style={{ marginTop: partesNaSessao > 1 ? 0 : 8 }}>
              <button className="botao botao-icone" aria-label="Passo anterior" disabled={indice === 0} onClick={() => { setIndice(indice - 1); setEditando(null); }}><IconeVoltar /></button>
              <h1 className="largo" style={{ fontSize: '1.5rem', fontWeight: 700, textAlign: 'center', flex: 1 }}>
                {blocoAtual ? nomeDoBloco(blocoAtual.plano) : exercicio?.nome ?? nomeDoExercicio(exercicios, atual!.exercicioId)}
              </h1>
              <button className="botao botao-icone" aria-label="Passo seguinte" disabled={indice >= passos.length - 1} onClick={() => { setIndice(indice + 1); setEditando(null); }}><IconeSeguinte /></button>
            </div>
            <span className="etiqueta-alvo" style={{ textAlign: 'center' }}>
              {blocoAtual ? 'Bloco' : 'Exercício'} {indice + 1} de {passos.length}
              {atual?.alvo?.length ? `, alvo ${atual.alvo.filter((a) => a.tipo !== 'aquecimento').length} × ${fmtAlvo(atual.alvo.find((a) => a.tipo !== 'aquecimento') ?? atual.alvo[0])}` : ''}
            </span>
          </>
        ) : (
          <div className="pilha" style={{ marginTop: 24 }}>
            <h1 className="titulo-ecra" style={{ fontSize: '1.75rem' }}>Sessão livre</h1>
            <p className="lima">Adiciona o primeiro exercício para registar Séries, ou um Bloco cronometrado para um circuito.</p>
          </div>
        )}
      </div>

      {blocoAtual && passo?.tipo === 'bloco' ? (
        <BlocoSessao
          resultado={blocoAtual}
          exercicios={exercicios}
          agora={agora}
          melhor={melhorAnterior(historico, blocoAtual.plano.id, sessao.id)}
          anteriores={resultadosAnteriores(historico, blocoAtual.plano.id, sessao.id)}
          aoMudar={(r) => mudarBloco(passo.i, r)}
          aoAdicionarExercicio={() => setEscolherBloco(passo.i)}
        />
      ) : (
      <>
      <div className="sessao-series">
        {atual && (
          <>
            <div className="grelha-serie lima pequeno" style={{ fontWeight: 500 }}>
              <span>Série</span><span>Carga</span><span>Reps</span><span style={{ textAlign: 'right' }}>RPE</span>
            </div>
            {atual.series.map((x, i) => {
              const cor = x.tipo === 'aquecimento' ? null : corTempera(x.rpe);
              const nEfetiva = atual.series.slice(0, i + 1).filter((y) => y.tipo !== 'aquecimento').length;
              return (
                <button
                  key={i}
                  className={`serie grelha-serie ${x.tipo === 'aquecimento' ? 'aquecimento' : ''} ${nova === i ? 'aquecer' : ''}`}
                  style={cor ? { background: cor.fundo, color: cor.texto, outline: editando === i ? '3px solid var(--grafite)' : undefined } : { outline: editando === i ? '3px solid var(--grafite)' : undefined }}
                  onClick={() => editar(i)}
                  aria-label={`Editar Série ${i + 1}`}
                >
                  <span className="num indice">{x.tipo === 'aquecimento' ? 'A' : nEfetiva}</span>
                  <span className="num">{fmtKg(x.kg)} kg{x.tipo === 'drop' ? ' (drop)' : x.tipo === 'falha' ? ' (falha)' : ''}</span>
                  <span className="num">{x.reps}</span>
                  <span className="num" style={{ textAlign: 'right', fontWeight: 800 }}>{x.tipo === 'aquecimento' ? '' : x.rpe != null ? fmtRpe(x.rpe) : '–'}</span>
                </button>
              );
            })}
            {editando == null && (
              <div className="serie grelha-serie por-fazer">
                <span className="num indice">{tipo === 'aquecimento' ? 'A' : atual.series.filter((y) => y.tipo !== 'aquecimento').length + 1}</span>
                <span>{alvoAtual ? `Alvo ${fmtAlvo(alvoAtual)}` : 'A registar'}</span>
              </div>
            )}
            {sugestao && (
              <div className="sugestao" aria-live="polite">
                <div className="linha entre">
                  <span>
                    <span className="lima">{sugestao.direcao === 'subir' ? 'Sobe para ' : sugestao.direcao === 'descer' ? 'Baixa para ' : 'Mantém '}</span>
                    <strong className="num">{fmtKg(sugestao.kg)} kg × {sugestao.reps}</strong>
                  </span>
                  {sugestaoAplicada ? (
                    <span className="lima pequeno" style={{ fontWeight: 600 }}>Aplicada</span>
                  ) : (
                    <button className="botao" style={{ minHeight: 40, background: 'var(--aco)' }} onClick={() => { setKg(sugestao.kg); setReps(sugestao.reps); }}>Aplicar</button>
                  )}
                </div>
                <span className="lima pequeno">{sugestao.motivo}</span>
                {sugestao.deload && <span className="pequeno" style={{ fontWeight: 600 }}>{sugestao.deload}</span>}
              </div>
            )}
            <div ref={fimLista} className="pilha" style={{ gap: 2, marginTop: 8, fontSize: '0.9375rem' }}>
              <span className="lima">
                Última vez: <span className="num" style={{ color: 'var(--grafite)', fontWeight: 600 }}>{ultimaTexto ?? 'primeira vez'}</span>
              </span>
            </div>
          </>
        )}
        <button className="botao botao-texto" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => setEscolher(true)}>
          <IconeMais /> Adicionar exercício
        </button>
        {novoFormato ? (
          <div className="placa">
            <strong>Novo Bloco cronometrado</strong>
            <div className="lista">
              {(['circuito', 'amrap', 'emom', 'fortime', 'intervalos'] as FormatoCronometrado[]).map((f) => (
                <button
                  key={f}
                  className="item"
                  onClick={async () => {
                    const s = structuredClone(sessao);
                    s.blocos = [...(s.blocos ?? []), { plano: novoBloco(f), depoisDe: s.exercicios.length }];
                    await guardar(s);
                    setNovoFormato(false);
                    setEditando(null);
                    setIndice(passosDaSessao(s).length - 1);
                  }}
                >
                  <span className="pilha" style={{ gap: 2 }}>
                    <strong>{NOMES_FORMATO[f]}</strong>
                    <span className="lima pequeno">{DESCRICAO_FORMATO[f]}</span>
                  </span>
                </button>
              ))}
            </div>
            <button className="botao" onClick={() => setNovoFormato(false)}>Cancelar</button>
          </div>
        ) : (
          <button className="botao botao-texto" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => setNovoFormato(true)}>
            <IconeMais /> Adicionar Bloco cronometrado
          </button>
        )}
      </div>

      {atual && (
        <div className="controlos">
          {descansoAte && restante > 0 && editando == null && (
            <div className="pilha" style={{ gap: 8 }}>
              <div className="descanso">
                <span className="lima">Descanso</span>
                <span className="num" style={{ fontSize: '2rem', fontWeight: 800 }}>{Math.floor(restante / 60)}:{String(restante % 60).padStart(2, '0')}</span>
                <div className="linha" style={{ gap: 6 }}>
                  <button className="botao" style={{ minHeight: 44, background: 'var(--aco)' }} onClick={() => setDescansoAte(descansoAte + 30000)}>+30 s</button>
                  <button className="botao" style={{ minHeight: 44, background: 'var(--aco)' }} onClick={() => setDescansoAte(null)}>Saltar</button>
                </div>
              </div>
              <div className="progresso-descanso"><div style={{ width: `${Math.min(100, (restante / (atual.descansoSeg || definicoes.descansoPadraoSeg)) * 100)}%` }} /></div>
            </div>
          )}
          <div className="ajustes">
            <div className="ajuste">
              <div className="valor">
                <input aria-label="Carga em kg" inputMode="decimal" style={{ width: largura(fmtKg(kg)) }} value={fmtKg(kg)} onChange={(e) => { const v = Number(e.target.value.replace(',', '.')); if (!Number.isNaN(v)) setKg(v); }} />
                <span className="lima">kg</span>
              </div>
              <button aria-label={`Menos ${fmtKg(salto)} kg`} onClick={() => setKg(Math.max(0, Math.round((kg - salto) * 100) / 100))}>−</button>
              <button aria-label={`Mais ${fmtKg(salto)} kg`} onClick={() => setKg(Math.round((kg + salto) * 100) / 100)}>+</button>
            </div>
            <div className="ajuste">
              <div className="valor">
                <input aria-label="Repetições" inputMode="numeric" style={{ width: largura(String(reps)) }} value={reps} onChange={(e) => { const v = Number(e.target.value); if (!Number.isNaN(v)) setReps(v); }} />
                <span className="lima">reps</span>
              </div>
              <button aria-label="Menos uma rep" onClick={() => setReps(Math.max(0, reps - 1))}>−</button>
              <button aria-label="Mais uma rep" onClick={() => setReps(reps + 1)}>+</button>
            </div>
          </div>
          <div className="tipos" role="group" aria-label="Tipo de Série">
            {(Object.keys(NOMES_TIPO) as TipoSerie[]).map((t) => (
              <button key={t} aria-pressed={tipo === t} aria-label={NOMES_TIPO[t]} onClick={() => setTipo(t)}>{CURTOS[t]}</button>
            ))}
          </div>
          {tipo !== 'aquecimento' && (
            <div className="escala-rpe" role="group" aria-label="RPE (opcional)">
              {ESCALA.map((v) => {
                const cor = corTempera(v)!;
                const on = rpe === v;
                return (
                  <button key={v} aria-pressed={on} aria-label={`RPE ${fmtRpe(v)}`} onClick={() => setRpe(on ? undefined : v)} style={on ? { background: cor.fundo, color: cor.texto } : undefined}>
                    {fmtRpe(v)}
                  </button>
                );
              })}
            </div>
          )}
          {editando != null ? (
            <div className="linha">
              <button className="botao botao-perigo" style={{ flex: 1, background: 'var(--aco)' }} onClick={apagarSerie}>Apagar</button>
              <button className="botao" style={{ flex: 1, background: 'var(--aco)' }} onClick={() => setEditando(null)}>Cancelar</button>
              <button className="botao botao-principal" style={{ flex: 2 }} onClick={registar}>Guardar Série</button>
            </div>
          ) : (
            <button className="botao botao-principal" onClick={registar}>Registar Série</button>
          )}
        </div>
      )}
      </>
      )}
    </div>
  );
}
