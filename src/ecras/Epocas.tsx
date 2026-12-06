import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFINICOES_PADRAO, type Divisao, type Epoca, type NivelTreino, type Programa, type Rotina } from '../db';
import { novoId } from '../db';
import { comecarPrograma } from '../acoes';
import { IconeBaixo, IconeCima, IconeFechar, IconeLixo, IconeVoltar } from '../Icones';
import { criarPrograma, datasDaEpoca, divisaoRecomendada, EPOCAS_MODELO, NOMES_DIVISAO_PROGRAMA, proximaSegunda, totalSemanas } from '../modelos';
import { NOMES_FASE, NOMES_NIVEL, NOMES_OBJETIVO, progressoPrograma } from '../periodizacao';
import { Passador } from './CriarPrograma';

const fmtData = (t: number, ano = false) => new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', ...(ano ? { year: 'numeric' } : {}) });
const lerData = (v: string) => (v ? new Date(`${v}T00:00:00`).getTime() : undefined);
const paraInput = (t?: number) => {
  if (t == null) return '';
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function estadoPrograma(p: Programa) {
  return p.terminadoEm ? 'Terminado' : p.iniciadoEm ? 'Ativo' : 'Por começar';
}

export function CriarEpoca(props: { aoFechar: () => void; aoCriar: (id: string) => void }) {
  const def = useLiveQuery(() => db.definicoes.get('definicoes')) ?? DEFINICOES_PADRAO;
  const biblioteca = useLiveQuery(() => db.exercicios.toArray());
  const [modelo, setModelo] = useState(EPOCAS_MODELO[0].id);
  const [nome, setNome] = useState('');
  const [dataAlvo, setDataAlvo] = useState('');
  const [nivel, setNivel] = useState<NivelTreino>('intermedio');
  const [dias, setDias] = useState<number | null>(null);
  const [divisao, setDivisao] = useState<Divisao | null>(null);
  if (!biblioteca) return null;
  const m = EPOCAS_MODELO.find((x) => x.id === modelo) ?? null;
  const nDias = dias ?? def.perfil?.diasPorSemana ?? 4;
  const div = divisao ?? divisaoRecomendada(nDias);
  const alvo = lerData(dataAlvo);
  const semanas = m ? totalSemanas(m.fases) : 0;
  const inicioPlaneado = alvo != null ? alvo - semanas * 7 * 86400_000 + 86400_000 : proximaSegunda();
  const curto = alvo != null && inicioPlaneado < Date.now() - 86400_000;

  const criar = async () => {
    const reutilizar = new Map<string, Rotina>();
    const programas: Programa[] = [];
    const rotinas: Rotina[] = [];
    for (const f of m?.fases ?? []) {
      const r = criarPrograma({ nome: f.nome, objetivo: f.objetivo, nivel, divisao: div, diasPorSemana: nDias, semanas: f.semanas, pico: f.pico, perfil: def.perfil, reutilizar }, biblioteca);
      programas.push({ ...r.programa, criadoEm: Date.now() + programas.length });
      rotinas.push(...r.rotinas);
    }
    const epoca: Epoca = {
      id: novoId(),
      nome: nome.trim() || m?.nome || 'Nova Época',
      objetivo: m?.descricao,
      dataAlvo: alvo,
      inicio: alvo == null ? proximaSegunda() : undefined,
      programas: programas.map((p) => p.id),
      criadaEm: Date.now(),
    };
    await db.transaction('rw', db.rotinas, db.programas, db.epocas, async () => {
      await db.rotinas.bulkAdd(rotinas);
      await db.programas.bulkAdd(programas);
      await db.epocas.add(epoca);
    });
    props.aoCriar(epoca.id);
  };

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <div className="linha entre">
          <h1 className="titulo-ecra" style={{ fontSize: '1.75rem' }}>Nova Época</h1>
          <button className="botao botao-icone" aria-label="Fechar" onClick={props.aoFechar}><IconeFechar /></button>
        </div>
        <span className="lima pequeno">Uma Época junta vários Programas seguidos rumo a um objetivo, por exemplo uma prova numa data.</span>

        <section className="pilha">
          <h2 className="subtitulo">Modelo</h2>
          <div className="lista">
            {EPOCAS_MODELO.map((e) => (
              <label key={e.id} className="item" style={{ alignItems: 'flex-start' }}>
                <span className="pilha" style={{ gap: 2 }}>
                  <strong>{e.nome}</strong>
                  <span className="lima pequeno">{e.descricao}</span>
                  <span className="lima pequeno">{e.fases.map((f) => `${f.nome} ${f.semanas} sem.`).join(' → ')}</span>
                </span>
                <input type="radio" name="modelo" checked={modelo === e.id} onChange={() => setModelo(e.id)} style={{ width: 24, height: 24, flexShrink: 0 }} />
              </label>
            ))}
            <label className="item">
              <span className="pilha" style={{ gap: 2 }}>
                <strong>Época vazia</strong>
                <span className="lima pequeno">Juntas depois os teus Programas.</span>
              </span>
              <input type="radio" name="modelo" checked={modelo === ''} onChange={() => setModelo('')} style={{ width: 24, height: 24, flexShrink: 0 }} />
            </label>
          </div>
        </section>

        <label className="campo">Data alvo (opcional, ex.: dia da prova)
          <input type="date" value={dataAlvo} onChange={(e) => setDataAlvo(e.target.value)} />
        </label>
        {m && (
          <span className="lima pequeno">
            {semanas} semanas. {alvo != null ? `Para acabar a ${fmtData(alvo, true)}, começa a ${fmtData(inicioPlaneado, true)}.` : `Começa na segunda-feira, ${fmtData(inicioPlaneado, true)}.`}
          </span>
        )}
        {curto && <div className="aviso">Já não há semanas suficientes até à data alvo. Podes começar na mesma e encurtar um Programa (remover semanas no ecrã do Programa).</div>}

        {m && (
          <section className="pilha">
            <h2 className="subtitulo">Para todos os Programas</h2>
            <div className="segmentos">
              {(Object.keys(NOMES_NIVEL) as NivelTreino[]).map((n) => <button key={n} aria-pressed={nivel === n} onClick={() => setNivel(n)}>{NOMES_NIVEL[n]}</button>)}
            </div>
            <Passador rotulo="Dias de treino por semana" valor={nDias} min={1} max={7} aoMudar={setDias} />
            <label className="campo">Divisão
              <select value={div} onChange={(e) => setDivisao(e.target.value as Divisao)}>
                {(['corpo-inteiro', 'superior-inferior', 'ppl', 'por-musculo'] as Divisao[]).map((d) => (
                  <option key={d} value={d}>{NOMES_DIVISAO_PROGRAMA[d]}{d === divisaoRecomendada(nDias) ? ' (recomendada)' : ''}</option>
                ))}
              </select>
            </label>
          </section>
        )}

        <label className="campo">Nome da Época
          <input value={nome} placeholder={m?.nome ?? 'Ex.: Época 2027'} onChange={(e) => setNome(e.target.value)} />
        </label>
        <button className="botao botao-principal" onClick={criar}>Criar Época</button>
      </div>
    </div>
  );
}

export function EcraEpoca(props: { epocaId: string; aoFechar: () => void; aoAbrirPrograma: (id: string) => void }) {
  const epoca = useLiveQuery(() => db.epocas.get(props.epocaId), [props.epocaId]);
  const programas = useLiveQuery(() => db.programas.toArray());
  const sessoes = useLiveQuery(() => db.sessoes.toArray());
  const [juntar, setJuntar] = useState('');
  const [apagar, setApagar] = useState(false);
  if (epoca === undefined || !programas || !sessoes) return null;
  if (epoca === null) { props.aoFechar(); return null; }
  const e = epoca;
  const daEpoca = e.programas.map((id) => programas.find((p) => p.id === id)).filter((p): p is Programa => !!p);
  const datas = datasDaEpoca(daEpoca, { inicio: e.inicio, dataAlvo: e.dataAlvo });
  const total = daEpoca.reduce((t, p) => t + p.semanas.length, 0);
  const guardar = (x: Partial<Epoca>) => db.epocas.update(e.id, x);
  const mover = (i: number, d: number) => {
    const lista = [...e.programas];
    [lista[i], lista[i + d]] = [lista[i + d], lista[i]];
    return guardar({ programas: lista });
  };
  const seguinte = daEpoca.find((p) => !p.iniciadoEm);
  const algumAtivo = daEpoca.some((p) => p.iniciadoEm && !p.terminadoEm);
  const fora = programas.filter((p) => !e.programas.includes(p.id));

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <div className="linha" style={{ gap: 4 }}>
          <button className="botao botao-icone" aria-label="Voltar" onClick={props.aoFechar}><IconeVoltar /></button>
          <span className="lima">Épocas</span>
        </div>
        <div className="pilha" style={{ gap: 4 }}>
          <h1 className="titulo-ecra" style={{ fontSize: '1.75rem' }}>{e.nome}</h1>
          <span className="lima">
            {total} semanas{datas.length ? ` · ${fmtData(datas[0].inicio)} a ${fmtData(datas[datas.length - 1].fim, true)}` : ''}
          </span>
          {e.objetivo && <span className="lima pequeno">{e.objetivo}</span>}
        </div>

        <div className="grelha-campos">
          <label className="campo">Data alvo
            <input type="date" value={paraInput(e.dataAlvo)} onChange={(x) => guardar({ dataAlvo: lerData(x.target.value), inicio: lerData(x.target.value) ? undefined : e.inicio ?? proximaSegunda() })} />
          </label>
          <label className="campo">Início
            <input type="date" value={paraInput(e.inicio ?? datas[0]?.inicio)} onChange={(x) => guardar({ inicio: lerData(x.target.value), dataAlvo: lerData(x.target.value) ? undefined : e.dataAlvo })} />
          </label>
        </div>
        <span className="lima pequeno">Com data alvo, as datas contam-se para trás a partir dela; sem ela, a partir do início. Os Programas avançam pelas Sessões feitas; as datas são o plano.</span>

        {seguinte && !algumAtivo && (
          <button className="botao botao-principal" onClick={async () => { await comecarPrograma(seguinte); props.aoAbrirPrograma(seguinte.id); }}>
            Começar {seguinte.nome}
          </button>
        )}

        <section className="pilha">
          <h2 className="subtitulo">Programas</h2>
          <div className="linha-tempo">
            {daEpoca.map((p, i) => {
              const pr = progressoPrograma(p, sessoes);
              return (
                <div key={p.id} className="placa" style={{ gap: 8 }}>
                  <div className="linha entre">
                    <button className="item" style={{ minHeight: 0, padding: 0, flexDirection: 'column', alignItems: 'flex-start', gap: 2 }} onClick={() => props.aoAbrirPrograma(p.id)}>
                      <strong>{i + 1}. {p.nome}</strong>
                      <span className="lima pequeno">{NOMES_OBJETIVO[p.objetivo]} · {p.semanas.length} semanas · {fmtData(datas[i].inicio)} a {fmtData(datas[i].fim)}</span>
                      <span className="lima pequeno">{estadoPrograma(p)}{p.iniciadoEm ? ` · ${pr.feitas}/${pr.total} Sessões` : ''}</span>
                    </button>
                    <div className="pilha" style={{ gap: 0 }}>
                      <button className="botao botao-icone" aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)}><IconeCima /></button>
                      <button className="botao botao-icone" aria-label="Descer" disabled={i === daEpoca.length - 1} onClick={() => mover(i, 1)}><IconeBaixo /></button>
                    </div>
                  </div>
                  <div className="faixa-semanas" aria-label={[...new Set(p.semanas.map((s) => NOMES_FASE[s.fase]))].join(', ')}>
                    {p.semanas.map((s, j) => <div key={j} className={`fase-semana fase-${s.fase}`}><span>{j + 1}</span></div>)}
                  </div>
                  <button className="botao botao-texto botao-perigo" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => guardar({ programas: e.programas.filter((x) => x !== p.id) })}>
                    Tirar da Época
                  </button>
                </div>
              );
            })}
          </div>
          <LegendaFases />
          {fora.length > 0 && (
            <div className="linha">
              <select className="pesquisa" style={{ flex: 1 }} value={juntar} onChange={(x) => setJuntar(x.target.value)} aria-label="Programa a juntar">
                <option value="">Juntar um Programa…</option>
                {fora.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
              <button className="botao" disabled={!juntar} onClick={async () => { await guardar({ programas: [...e.programas, juntar] }); setJuntar(''); }}>Juntar</button>
            </div>
          )}
        </section>

        {apagar ? (
          <div className="aviso pilha">
            <span>Apagar a Época? Os Programas e as Rotinas ficam.</span>
            <div className="linha">
              <button className="botao" style={{ flex: 1 }} onClick={() => setApagar(false)}>Cancelar</button>
              <button className="botao botao-perigo" style={{ flex: 1 }} onClick={async () => { await db.epocas.delete(e.id); props.aoFechar(); }}>Apagar Época</button>
            </div>
          </div>
        ) : (
          <button className="botao botao-texto botao-perigo" onClick={() => setApagar(true)}><IconeLixo /> Apagar Época</button>
        )}
      </div>
    </div>
  );
}

export function LegendaFases() {
  return (
    <div className="fichas legenda-fases">
      {(['base', 'acumulacao', 'intensificacao', 'realizacao', 'pico', 'deload'] as const).map((f) => (
        <span key={f} className="linha pequeno" style={{ gap: 4 }}><span className={`fase-semana fase-${f}`} style={{ width: 14, height: 14 }} />{NOMES_FASE[f]}</span>
      ))}
    </div>
  );
}
