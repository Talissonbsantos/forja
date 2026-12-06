import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Fase, type ModalidadeCombate, type NivelTreino, type Objetivo, type Programa, type SemanaPrograma } from '../db';
import { comecarPrograma, iniciarSessaoDoPrograma } from '../acoes';
import { IconeBaixo, IconeCima, IconeLixo, IconeSeguinte, IconeVoltar } from '../Icones';
import { NOMES_DIVISAO_PROGRAMA, NOMES_MODALIDADE_CURTOS, rotinaCombate } from '../modelos';
import {
  DESCRICAO_FASE,
  descreverSemana,
  inserirDeload,
  minutosEstimados,
  NOMES_FASE,
  NOMES_NIVEL,
  NOMES_OBJETIVO,
  programaAtivo,
  progressoPrograma,
  proximaSessao,
  semanaDeload,
  semanaPico,
  semanasModelo,
  volumePlaneado,
} from '../periodizacao';
import { gamaDe } from '../progresso';
import { BarrasMusculo } from './BarrasMusculo';

const FASES = Object.keys(NOMES_FASE) as Fase[];
const ordinal = (n: number) => `${n + 1}.ª Sessão`;

/** Linha com − valor + para um ajuste da semana. */
function Ajuste(props: { rotulo: string; valor: number; passo?: number; aoMudar: (n: number) => void }) {
  const passo = props.passo ?? 1;
  const txt = props.valor > 0 ? `+${props.valor}` : props.valor < 0 ? `−${-props.valor}` : '0';
  return (
    <div className="linha entre">
      <span>{props.rotulo}</span>
      <div className="passador" style={{ gridTemplateColumns: '48px 3.5em 48px' }}>
        <button aria-label={`Menos ${props.rotulo}`} onClick={() => props.aoMudar(props.valor - passo)}>−</button>
        <span className="valor" style={{ fontSize: '1.375rem' }}>{txt.replace('.', ',')}</span>
        <button aria-label={`Mais ${props.rotulo}`} onClick={() => props.aoMudar(props.valor + passo)}>+</button>
      </div>
    </div>
  );
}

export function EcraPrograma(props: { programaId: string; aoFechar: () => void; aoEditarRotina: (id: string) => void; aoAbrirSessao: () => void }) {
  const programa = useLiveQuery(() => db.programas.get(props.programaId), [props.programaId]);
  const programas = useLiveQuery(() => db.programas.toArray());
  const rotinas = useLiveQuery(() => db.rotinas.orderBy('nome').toArray());
  const sessoes = useLiveQuery(() => db.sessoes.toArray());
  const exercicios = useLiveQuery(() => db.exercicios.toArray());
  const def = useLiveQuery(() => db.definicoes.get('definicoes'));
  const [semanaAberta, setSemanaAberta] = useState<number | null>(null);
  const [semanaVolume, setSemanaVolume] = useState<number | null>(null);
  const [juntar, setJuntar] = useState<number | null>(null);
  const [apagar, setApagar] = useState(false);
  const [refazer, setRefazer] = useState(false);
  if (programa === undefined || !programas || !rotinas || !sessoes || !exercicios) return null;
  if (programa === null) { props.aoFechar(); return null; }
  const p = programa;

  const guardar = (np: Programa) => db.programas.put(np);
  const ativo = programaAtivo(programas);
  const eAtivo = ativo?.id === p.id;
  const pos = proximaSessao(p, sessoes);
  const prog = progressoPrograma(p, sessoes);
  const rotina = (id: string) => rotinas.find((r) => r.id === id);
  const semanaAtual = pos?.semana ?? p.semanas.length - 1;
  const sv = Math.min(semanaVolume ?? semanaAtual, p.semanas.length - 1);
  const volume = sv >= 0 ? volumePlaneado(p, sv, rotinas, exercicios) : [];
  const gama = gamaDe(def);

  const mudarSemana = (i: number, s: Partial<SemanaPrograma>) => {
    const semanas = [...p.semanas];
    semanas[i] = { ...semanas[i], ...s };
    return guardar({ ...p, semanas });
  };
  const mudarFase = (i: number, fase: Fase) => {
    if (fase === 'deload') return mudarSemana(i, semanaDeload());
    if (fase === 'pico') return mudarSemana(i, semanaPico());
    return mudarSemana(i, { fase, fatorSeries: undefined });
  };
  const mudarDias = (f: (d: Programa['dias']) => void) => {
    const dias = structuredClone(p.dias);
    f(dias);
    return guardar({ ...p, dias });
  };

  const comecarSessao = async () => {
    if (!pos) return;
    if (await iniciarSessaoDoPrograma(p, pos)) props.aoAbrirSessao();
  };

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <div className="linha" style={{ gap: 4 }}>
          <button className="botao botao-icone" aria-label="Voltar" onClick={props.aoFechar}><IconeVoltar /></button>
          <span className="lima">Programas</span>
        </div>
        <div className="pilha" style={{ gap: 4 }}>
          <h1 className="titulo-ecra" style={{ fontSize: '1.75rem' }}>{p.nome}</h1>
          <span className="lima">{NOMES_OBJETIVO[p.objetivo]} · {NOMES_NIVEL[p.nivel]} · {NOMES_DIVISAO_PROGRAMA[p.divisao]} · {p.semanas.length} semanas</span>
        </div>

        <section className="placa">
          {eAtivo && pos ? (
            <>
              <div className="linha entre">
                <strong>Semana {pos.semana + 1} de {p.semanas.length} · {NOMES_FASE[p.semanas[pos.semana].fase]}</strong>
                <span className="lima pequeno num">{prog.feitas}/{prog.total}</span>
              </div>
              <div className="progresso-descanso"><div style={{ width: `${(prog.feitas / Math.max(1, prog.total)) * 100}%` }} /></div>
              <span>A seguir: Dia {pos.dia + 1}{p.dias[pos.dia].rotinas.length > 1 ? `, ${ordinal(pos.turno)}` : ''} · <strong>{rotina(p.dias[pos.dia].rotinas[pos.turno])?.nome ?? 'Rotina apagada'}</strong></span>
              <button className="botao botao-principal" disabled={!rotina(p.dias[pos.dia].rotinas[pos.turno])} onClick={comecarSessao}>Começar Sessão</button>
              <button className="botao" onClick={() => guardar({ ...p, saltados: [...p.saltados, pos] })}>Saltar esta Sessão</button>
            </>
          ) : eAtivo && !pos ? (
            <>
              <strong>Programa completo. Bom trabalho!</strong>
              <button className="botao botao-principal" onClick={() => guardar({ ...p, terminadoEm: Date.now() })}>Marcar como terminado</button>
            </>
          ) : p.terminadoEm ? (
            <span className="lima">Terminado a {new Date(p.terminadoEm).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })} ({prog.feitas} de {prog.total} Sessões).</span>
          ) : (
            <>
              <span className="lima pequeno">
                O Programa avança pela ordem dos dias e não pelo calendário: se falhares um dia, a seguir propõe a Sessão pendente.
                {ativo ? ` Ao começar, o Programa "${ativo.nome}" deixa de estar ativo.` : ''}
              </span>
              <button className="botao botao-principal" disabled={!p.dias.some((d) => d.rotinas.length)} onClick={() => comecarPrograma(p)}>Começar Programa</button>
            </>
          )}
        </section>

        <section className="pilha">
          <div className="linha entre">
            <h2 className="subtitulo">Semanas</h2>
            <button className="botao botao-texto" onClick={() => setRefazer(!refazer)}>Refazer semanas</button>
          </div>
          {refazer && <Refazer programa={p} aoFeito={(np) => { guardar(np); setRefazer(false); }} />}
          <div className="faixa-semanas" aria-hidden="true">
            {p.semanas.map((s, i) => (
              <div key={i} className={`fase-semana fase-${s.fase}${i === pos?.semana && eAtivo ? ' atual' : ''}`}><span>{i + 1}</span></div>
            ))}
          </div>
          <div className="lista">
            {p.semanas.map((s, i) => (
              <div key={i} className="pilha" style={{ gap: 8, paddingBottom: semanaAberta === i ? 12 : 0 }}>
                <button className="item" onClick={() => setSemanaAberta(semanaAberta === i ? null : i)} aria-expanded={semanaAberta === i}>
                  <span className="pilha" style={{ gap: 2 }}>
                    <strong>Semana {i + 1} · {NOMES_FASE[s.fase]}{i === pos?.semana && eAtivo ? ' · agora' : ''}</strong>
                    <span className="lima pequeno">{descreverSemana(s)}</span>
                  </span>
                  <span className="lima">{semanaAberta === i ? <IconeCima /> : <IconeBaixo />}</span>
                </button>
                {semanaAberta === i && (
                  <div className="pilha">
                    <label className="campo">Fase
                      <select value={s.fase} onChange={(e) => mudarFase(i, e.target.value as Fase)}>
                        {FASES.map((f) => <option key={f} value={f}>{NOMES_FASE[f]}</option>)}
                      </select>
                    </label>
                    <span className="lima pequeno">{DESCRICAO_FASE[s.fase]}</span>
                    <label className="linha entre">
                      <span>Metade das séries</span>
                      <input type="checkbox" checked={(s.fatorSeries ?? 1) < 1} onChange={(e) => mudarSemana(i, { fatorSeries: e.target.checked ? 0.5 : undefined })} style={{ width: 28, height: 28 }} />
                    </label>
                    <Ajuste rotulo="Séries por exercício" valor={s.seriesDelta} aoMudar={(n) => mudarSemana(i, { seriesDelta: Math.max(-3, Math.min(3, n)) })} />
                    <Ajuste rotulo="Repetições" valor={s.repsDelta} aoMudar={(n) => mudarSemana(i, { repsDelta: Math.max(-5, Math.min(5, n)) })} />
                    <Ajuste rotulo="RPE alvo" valor={s.rpeDelta} passo={0.5} aoMudar={(n) => mudarSemana(i, { rpeDelta: Math.max(-3, Math.min(2, n)) })} />
                    <span className="lima pequeno">Os ajustes aplicam-se às Séries alvo das Rotinas quando começas a Sessão; as Rotinas não mudam.</span>
                    <div className="linha">
                      <button className="botao" style={{ flex: 1 }} onClick={() => { guardar(inserirDeload(p, i)); setSemanaAberta(null); }}>Inserir Deload a seguir</button>
                      <button className="botao botao-icone botao-perigo" aria-label={`Remover semana ${i + 1}`} disabled={p.semanas.length <= 1}
                        onClick={() => { guardar({ ...p, semanas: p.semanas.filter((_, j) => j !== i) }); setSemanaAberta(null); }}><IconeLixo /></button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
          <button className="botao" onClick={() => guardar({ ...p, semanas: [...p.semanas, { ...(p.semanas.filter((s) => s.fase !== 'deload' && s.fase !== 'pico').at(-1) ?? { fase: 'base', seriesDelta: 0, repsDelta: 0, rpeDelta: 0 }) }] })}>Acrescentar semana</button>
        </section>

        <section className="pilha">
          <h2 className="subtitulo">Dias de treino ({p.dias.length} por semana)</h2>
          {p.dias.map((d, i) => (
            <div key={i} className="placa" style={{ gap: 8 }}>
              <div className="linha entre">
                <strong>Dia {i + 1}</strong>
                <div className="linha" style={{ gap: 0 }}>
                  <button className="botao botao-icone" aria-label="Subir dia" disabled={i === 0} onClick={() => mudarDias((ds) => { [ds[i - 1], ds[i]] = [ds[i], ds[i - 1]]; })}><IconeCima /></button>
                  <button className="botao botao-icone" aria-label="Descer dia" disabled={i === p.dias.length - 1} onClick={() => mudarDias((ds) => { [ds[i + 1], ds[i]] = [ds[i], ds[i + 1]]; })}><IconeBaixo /></button>
                  <button className="botao botao-icone botao-perigo" aria-label={`Remover dia ${i + 1}`} disabled={p.dias.length <= 1} onClick={() => mudarDias((ds) => { ds.splice(i, 1); })}><IconeLixo /></button>
                </div>
              </div>
              {d.rotinas.length === 0 && <span className="lima pequeno">Sem Sessões: junta uma Rotina.</span>}
              {d.rotinas.map((rid, t) => {
                const r = rotina(rid);
                return (
                  <div key={t} className="linha entre">
                    <button className="item" style={{ minHeight: 48, padding: 0 }} onClick={() => r && props.aoEditarRotina(r.id)}>
                      <span className="pilha" style={{ gap: 0 }}>
                        {d.rotinas.length > 1 && <span className="lima pequeno">{ordinal(t)}</span>}
                        <span>{r?.nome ?? 'Rotina apagada'}</span>
                      </span>
                      {r && <span className="lima pequeno">~{minutosEstimados(r)} min</span>}
                    </button>
                    <button className="botao botao-icone botao-perigo" aria-label={`Tirar ${r?.nome ?? 'Sessão'} do dia ${i + 1}`} onClick={() => mudarDias((ds) => { ds[i].rotinas.splice(t, 1); })}><IconeLixo /></button>
                  </div>
                );
              })}
              {juntar === i ? (
                <JuntarSessao
                  rotinas={rotinas.map((r) => ({ id: r.id, nome: r.nome }))}
                  aoEscolher={async (escolha) => {
                    let id = escolha.rotinaId;
                    if (escolha.combate) {
                      const r = rotinaCombate(escolha.combate);
                      await db.rotinas.add(r);
                      id = r.id;
                    }
                    if (id) await mudarDias((ds) => { ds[i].rotinas.push(id!); });
                    setJuntar(null);
                  }}
                  aoCancelar={() => setJuntar(null)}
                />
              ) : (
                <button className="botao botao-texto" onClick={() => setJuntar(i)}>Juntar Sessão a este dia</button>
              )}
            </div>
          ))}
          <button className="botao" onClick={() => mudarDias((ds) => { ds.push({ rotinas: [] }); })} disabled={p.dias.length >= 14}>Acrescentar dia</button>
        </section>

        <section className="placa">
          <div className="linha entre">
            <h2 className="subtitulo">Séries por músculo</h2>
            <div className="linha" style={{ gap: 0 }}>
              <button className="botao botao-icone" aria-label="Semana anterior" disabled={sv <= 0} onClick={() => setSemanaVolume(sv - 1)}><IconeVoltar /></button>
              <button className="botao botao-icone" aria-label="Semana seguinte" disabled={sv >= p.semanas.length - 1} onClick={() => setSemanaVolume(sv + 1)}><IconeSeguinte /></button>
            </div>
          </div>
          <span className="lima pequeno">Planeadas na semana {sv + 1} ({NOMES_FASE[p.semanas[sv]?.fase ?? 'base']}). A faixa marca {gama.min} a {gama.max} Séries efetivas por semana; muda-a no Perfil.</span>
          {volume.length ? <BarrasMusculo valores={volume} gama={gama} /> : <span className="lima pequeno">Sem Blocos de Séries nas Rotinas.</span>}
        </section>

        <div className="pilha">
          {eAtivo && <button className="botao" onClick={() => guardar({ ...p, terminadoEm: Date.now() })}>Terminar Programa</button>}
          {apagar ? (
            <div className="aviso pilha">
              <span>Apagar o Programa? As Rotinas e as Sessões feitas ficam.</span>
              <div className="linha">
                <button className="botao" style={{ flex: 1 }} onClick={() => setApagar(false)}>Cancelar</button>
                <button className="botao botao-perigo" style={{ flex: 1 }} onClick={async () => {
                  await db.transaction('rw', db.programas, db.epocas, async () => {
                    await db.programas.delete(p.id);
                    for (const e of await db.epocas.toArray()) if (e.programas.includes(p.id)) await db.epocas.update(e.id, { programas: e.programas.filter((x) => x !== p.id) });
                  });
                  props.aoFechar();
                }}>Apagar Programa</button>
              </div>
            </div>
          ) : (
            <button className="botao botao-texto botao-perigo" onClick={() => setApagar(true)}>Apagar Programa</button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Escolher uma Rotina já feita, ou criar uma de combate, para juntar a um dia. */
function JuntarSessao(props: { rotinas: { id: string; nome: string }[]; aoEscolher: (e: { rotinaId?: string; combate?: ModalidadeCombate }) => void; aoCancelar: () => void }) {
  const [valor, setValor] = useState('');
  return (
    <div className="pilha">
      <label className="campo">Sessão a juntar
        <select value={valor} onChange={(e) => setValor(e.target.value)}>
          <option value="">Escolhe</option>
          <optgroup label="Nova Rotina de combate">
            {(['muaythai', 'bjj', 'boxe', 'kickboxing'] as ModalidadeCombate[]).map((m) => <option key={m} value={`combate:${m}`}>{NOMES_MODALIDADE_CURTOS[m]}</option>)}
          </optgroup>
          <optgroup label="As tuas Rotinas">
            {props.rotinas.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
          </optgroup>
        </select>
      </label>
      <div className="linha">
        <button className="botao" style={{ flex: 1 }} onClick={props.aoCancelar}>Cancelar</button>
        <button className="botao" style={{ flex: 1, background: 'var(--acao)', color: 'var(--sobre-acao)' }} disabled={!valor}
          onClick={() => props.aoEscolher(valor.startsWith('combate:') ? { combate: valor.slice(8) as ModalidadeCombate } : { rotinaId: valor })}>Juntar</button>
      </div>
    </div>
  );
}

/** Gerar as semanas de novo com outro Objetivo, Nível, duração ou Pico. */
function Refazer(props: { programa: Programa; aoFeito: (p: Programa) => void }) {
  const [objetivo, setObjetivo] = useState<Objetivo>(props.programa.objetivo);
  const [nivel, setNivel] = useState<NivelTreino>(props.programa.nivel);
  const [n, setN] = useState(props.programa.semanas.length);
  const [pico, setPico] = useState(props.programa.semanas.at(-1)?.fase === 'pico');
  return (
    <div className="aviso pilha">
      <span className="pequeno">Substitui as semanas pelas do modelo. As Rotinas não mudam.</span>
      <label className="campo">Objetivo
        <select value={objetivo} onChange={(e) => setObjetivo(e.target.value as Objetivo)}>
          {(Object.keys(NOMES_OBJETIVO) as Objetivo[]).map((o) => <option key={o} value={o}>{NOMES_OBJETIVO[o]}</option>)}
        </select>
      </label>
      <label className="campo">Nível de treino
        <select value={nivel} onChange={(e) => setNivel(e.target.value as NivelTreino)}>
          {(Object.keys(NOMES_NIVEL) as NivelTreino[]).map((x) => <option key={x} value={x}>{NOMES_NIVEL[x]}</option>)}
        </select>
      </label>
      <label className="campo">Semanas
        <input inputMode="numeric" value={n} onChange={(e) => setN(Math.max(1, Math.min(16, Number(e.target.value) || 1)))} />
      </label>
      <label className="linha entre">
        <span>Acabar com Pico</span>
        <input type="checkbox" checked={pico} onChange={(e) => setPico(e.target.checked)} style={{ width: 28, height: 28 }} />
      </label>
      <button className="botao" style={{ background: 'var(--acao)', color: 'var(--sobre-acao)' }}
        onClick={() => props.aoFeito({ ...props.programa, objetivo, nivel, semanas: semanasModelo(objetivo, nivel, n, pico) })}>Gerar semanas</button>
    </div>
  );
}
