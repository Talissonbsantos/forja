import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, novoId, type Bloco, type BlocoCronometrado, type Exercicio, type FormatoCronometrado, type Rotina, type SerieAlvo, type TipoSerie, type Unidade } from '../db';
import { nomeDoExercicio } from '../logica';
import { DESCRICAO_FORMATO, eCronometrado, NOMES_FORMATO, NOMES_UNIDADE, novoBloco, resumoFormato, unidadePadrao } from '../circuitos';
import { EscolherExercicio } from './EscolherExercicio';
import { IconeBaixo, IconeCima, IconeFechar, IconeLixo, IconeMais } from '../Icones';

export const NOMES_TIPO: Record<TipoSerie, string> = { aquecimento: 'Aquecimento', normal: 'Normal', drop: 'Drop set', falha: 'Até à falha' };
const SERIE_PADRAO: SerieAlvo = { tipo: 'normal', repsMin: 8, repsMax: 12, rpeAlvo: 8 };

const numero = (v: string) => (v === '' ? undefined : Number(v.replace(',', '.')));
const FORMATOS: FormatoCronometrado[] = ['circuito', 'amrap', 'emom', 'fortime', 'intervalos'];

export function EditorRotina(props: { rotinaId: string; aoFechar: () => void }) {
  const exercicios = useLiveQuery(() => db.exercicios.toArray());
  const [rotina, setRotina] = useState<Rotina | null>(null);
  const [escolher, setEscolher] = useState<{ bloco?: number } | null>(null);
  const [novoFormato, setNovoFormato] = useState(false);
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
          const alvo = escolher.bloco != null ? rotina.blocos[escolher.bloco] : undefined;
          if (alvo && eCronometrado(alvo)) {
            mudarBlocos((b) => { (b[escolher.bloco!] as BlocoCronometrado).itens.push(itemPadrao(e)); return b; });
            setEscolher(null);
            return;
          }
          const item = { exercicioId: e.id, descansoSeg: 120, series: [SERIE_PADRAO, SERIE_PADRAO, SERIE_PADRAO].map((s) => ({ ...s })) };
          mudarBlocos((b) => {
            const destino = escolher.bloco != null ? b[escolher.bloco] : undefined;
            if (destino && !eCronometrado(destino)) destino.exercicios.push(item);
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

        {rotina.blocos.map((bloco, bi) => {
          const mover = (
            <div className="linha" style={{ gap: 0 }}>
              <button className="botao botao-icone" aria-label="Subir Bloco" disabled={bi === 0} onClick={() => mudarBlocos((b) => { [b[bi - 1], b[bi]] = [b[bi], b[bi - 1]]; return b; })}><IconeCima /></button>
              <button className="botao botao-icone" aria-label="Descer Bloco" disabled={bi === rotina.blocos.length - 1} onClick={() => mudarBlocos((b) => { [b[bi + 1], b[bi]] = [b[bi], b[bi + 1]]; return b; })}><IconeBaixo /></button>
            </div>
          );
          if (eCronometrado(bloco)) {
            return (
              <EditorBlocoCronometrado
                key={bloco.id}
                bloco={bloco}
                numero={bi + 1}
                exercicios={exercicios}
                mover={mover}
                aoMudar={(nb) => mudarBlocos((b) => { b[bi] = nb; return b; })}
                aoRemover={() => mudarBlocos((b) => { b.splice(bi, 1); return b; })}
                aoAdicionar={() => setEscolher({ bloco: bi })}
              />
            );
          }
          return (
          <div key={bloco.id} className="placa">
            <div className="linha entre">
              <span className="lima pequeno">{bloco.exercicios.length > 1 ? `Bloco ${bi + 1}, superset` : `Bloco ${bi + 1}, Séries`}</span>
              {mover}
            </div>
            {bloco.exercicios.map((ex, ei) => (
              <div key={ei} className="pilha" style={{ gap: 8 }}>
                <div className="linha entre">
                  <strong style={{ fontSize: '1.125rem' }}>{nomeDoExercicio(exercicios, ex.exercicioId)}</strong>
                  <button
                    className="botao botao-icone botao-perigo"
                    aria-label="Remover exercício"
                    onClick={() => mudarBlocos((b) => { (b[bi] as typeof bloco).exercicios.splice(ei, 1); return b.filter((x) => eCronometrado(x) || x.exercicios.length > 0); })}
                  ><IconeLixo /></button>
                </div>
                <div className="grelha-serie lima pequeno" style={{ gridTemplateColumns: '1.6fr 1fr 1fr 1fr 44px', padding: 0, gap: 6 }}>
                  <span>Tipo</span><span>Reps mín.</span><span>Reps máx.</span><span>RPE alvo</span><span />
                </div>
                {ex.series.map((s, si) => {
                  const mudar = (p: Partial<SerieAlvo>) => mudarBlocos((b) => { Object.assign((b[bi] as typeof bloco).exercicios[ei].series[si], p); return b; });
                  return (
                    <div key={si} className="grelha-serie campo" style={{ gridTemplateColumns: '1.6fr 1fr 1fr 1fr 44px', padding: 0, gap: 6 }}>
                      <select aria-label={`Tipo da Série ${si + 1}`} value={s.tipo} onChange={(e) => mudar({ tipo: e.target.value as TipoSerie })} style={{ fontSize: '0.875rem', padding: '0 6px' }}>
                        {Object.entries(NOMES_TIPO).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                      </select>
                      <input aria-label={`Reps mínimas da Série ${si + 1}`} inputMode="numeric" value={s.repsMin} onChange={(e) => mudar({ repsMin: numero(e.target.value) ?? 0 })} />
                      <input aria-label={`Reps máximas da Série ${si + 1}`} inputMode="numeric" value={s.repsMax} onChange={(e) => mudar({ repsMax: numero(e.target.value) ?? 0 })} />
                      <input aria-label={`RPE alvo da Série ${si + 1}`} inputMode="decimal" value={s.rpeAlvo ?? ''} onChange={(e) => mudar({ rpeAlvo: numero(e.target.value) })} />
                      <button className="botao botao-icone" aria-label={`Remover Série ${si + 1}`} onClick={() => mudarBlocos((b) => { (b[bi] as typeof bloco).exercicios[ei].series.splice(si, 1); return b; })}><IconeLixo /></button>
                    </div>
                  );
                })}
                <div className="linha entre">
                  <button className="botao" onClick={() => mudarBlocos((b) => { const ss = (b[bi] as typeof bloco).exercicios[ei].series; ss.push({ ...(ss[ss.length - 1] ?? SERIE_PADRAO) }); return b; })}>
                    <IconeMais /> Série
                  </button>
                  <label className="campo" style={{ flexDirection: 'row', alignItems: 'center' }}>Descanso (s)
                    <input style={{ width: '5.5em' }} inputMode="numeric" value={ex.descansoSeg} onChange={(e) => mudarBlocos((b) => { (b[bi] as typeof bloco).exercicios[ei].descansoSeg = numero(e.target.value) ?? 0; return b; })} />
                  </label>
                </div>
              </div>
            ))}
            <button className="botao botao-texto" onClick={() => setEscolher({ bloco: bi })}>Juntar exercício em superset</button>
          </div>
          );
        })}

        <button className="botao" onClick={() => setEscolher({})}><IconeMais /> Adicionar exercício</button>
        {novoFormato ? (
          <div className="placa">
            <div className="linha entre">
              <strong>Formato do novo Bloco</strong>
              <button className="botao botao-icone" aria-label="Cancelar" onClick={() => setNovoFormato(false)}><IconeFechar /></button>
            </div>
            <div className="lista">
              {FORMATOS.map((f) => (
                <button key={f} className="item" onClick={() => { mudarBlocos((b) => [...b, novoBloco(f)]); setNovoFormato(false); }}>
                  <span className="pilha" style={{ gap: 2 }}>
                    <strong>{NOMES_FORMATO[f]}</strong>
                    <span className="lima pequeno">{DESCRICAO_FORMATO[f]}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <button className="botao" onClick={() => setNovoFormato(true)}><IconeMais /> Adicionar Bloco cronometrado</button>
        )}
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

const itemPadrao = (e: Exercicio) => {
  const unidade = unidadePadrao(e);
  return { exercicioId: e.id, unidade, quantidade: unidade === 'm' ? (e.padrao === 'Transporte' ? 50 : 500) : 10 };
};

/** Campo numérico em segundos ou minutos. */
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

function EditorBlocoCronometrado(props: {
  bloco: BlocoCronometrado;
  numero: number;
  exercicios: Exercicio[];
  mover: React.ReactNode;
  aoMudar: (b: BlocoCronometrado) => void;
  aoRemover: () => void;
  aoAdicionar: () => void;
}) {
  const { bloco } = props;
  const mudar = (p: Partial<BlocoCronometrado>) => props.aoMudar({ ...bloco, ...p });
  const mudarItem = (i: number, p: Partial<BlocoCronometrado['itens'][number]>) =>
    mudar({ itens: bloco.itens.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const f = bloco.formato;

  return (
    <div className="placa">
      <div className="linha entre">
        <span className="lima pequeno">Bloco {props.numero}, {f === 'circuito' ? 'Circuito, ' : ''}{resumoFormato(bloco)}</span>
        {props.mover}
      </div>
      <label className="campo">Nome (opcional)
        <input value={bloco.nome ?? ''} placeholder={bloco.hyrox ? 'Ex.: Simulação Hyrox' : 'Ex.: Finisher'} onChange={(e) => mudar({ nome: e.target.value })} />
      </label>
      <div className="grelha-campos">
        {f === 'amrap' && <CampoNumero rotulo="Duração (min)" valor={bloco.duracaoSeg} escala={60} aoMudar={(v) => mudar({ duracaoSeg: v ?? 0 })} />}
        {f !== 'amrap' && <CampoNumero rotulo={f === 'emom' ? 'Intervalos' : 'Rondas'} valor={bloco.rondas} aoMudar={(v) => mudar({ rondas: Math.max(1, v ?? 1) })} />}
        {f === 'emom' && <CampoNumero rotulo="A cada (s)" valor={bloco.intervaloSeg} aoMudar={(v) => mudar({ intervaloSeg: Math.max(5, v ?? 60) })} />}
        {f === 'fortime' && <CampoNumero rotulo="Limite (min, opcional)" valor={bloco.duracaoSeg} escala={60} aoMudar={(v) => mudar({ duracaoSeg: v || undefined })} />}
        {f === 'intervalos' && <CampoNumero rotulo="Trabalho (s)" valor={bloco.trabalhoSeg} aoMudar={(v) => mudar({ trabalhoSeg: Math.max(1, v ?? 20) })} />}
        {(f === 'intervalos' || f === 'circuito') && <CampoNumero rotulo={f === 'circuito' ? 'Descanso entre rondas (s)' : 'Descanso (s)'} valor={bloco.descansoSeg} aoMudar={(v) => mudar({ descansoSeg: v ?? 0 })} />}
        {(f === 'intervalos' || f === 'emom') && <CampoNumero rotulo="Séries" valor={bloco.series ?? 1} aoMudar={(v) => mudar({ series: Math.max(1, v ?? 1) })} />}
        {(f === 'intervalos' || f === 'emom') && (bloco.series ?? 1) > 1 && (
          <CampoNumero rotulo="Descanso entre séries (s)" valor={bloco.descansoSeriesSeg} aoMudar={(v) => mudar({ descansoSeriesSeg: v ?? 0 })} />
        )}
      </div>
      {(f === 'intervalos' || f === 'emom') && (
        <label className="linha" style={{ minHeight: 'var(--toque)', fontSize: '0.9375rem' }}>
          <input type="checkbox" style={{ width: 24, height: 24, accentColor: 'var(--acao)' }} checked={!!bloco.alternar} onChange={(e) => mudar({ alternar: e.target.checked })} />
          <span>Um exercício por ronda, pela ordem da lista. Repete um exercício na lista para o fazer em mais rondas.</span>
        </label>
      )}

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
      <div className="linha entre">
        <button className="botao" onClick={props.aoAdicionar}><IconeMais /> Exercício</button>
        <button className="botao botao-texto botao-perigo" onClick={props.aoRemover}>Remover Bloco</button>
      </div>
    </div>
  );
}
