import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { NOMES_DIVISAO_PROGRAMA, datasDaEpoca } from '../modelos';
import { NOMES_FASE, NOMES_NIVEL, NOMES_OBJETIVO, programaAtivo, progressoPrograma, proximaSessao } from '../periodizacao';
import { Rotinas } from './Rotinas';
import { CriarPrograma } from './CriarPrograma';
import { EcraPrograma } from './EcraPrograma';
import { CriarEpoca, EcraEpoca, estadoPrograma } from './Epocas';

type Vista = 'programas' | 'epocas' | 'rotinas';

const fmtData = (t: number) => new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' });

/** Separador Programas: Programas (mesociclos), Épocas (macrociclos) e Rotinas. */
export function Planear(props: { aoEditarRotina: (id: string) => void; aoAbrirSessao: () => void; abrirPrograma?: string | null; aoAbrirPrograma: (id: string | null) => void }) {
  const [vista, setVista] = useState<Vista>('programas');
  const [criar, setCriar] = useState<'programa' | 'epoca' | null>(null);
  const [epoca, setEpoca] = useState<string | null>(null);
  const programas = useLiveQuery(() => db.programas.orderBy('criadoEm').reverse().toArray());
  const epocas = useLiveQuery(() => db.epocas.orderBy('criadaEm').reverse().toArray());
  const sessoes = useLiveQuery(() => db.sessoes.toArray());
  const rotinas = useLiveQuery(() => db.rotinas.toArray());
  const programa = props.abrirPrograma ?? null;
  const setPrograma = props.aoAbrirPrograma;

  if (criar === 'programa') return <CriarPrograma aoFechar={() => setCriar(null)} aoCriar={(id) => { setCriar(null); setPrograma(id); }} />;
  if (criar === 'epoca') return <CriarEpoca aoFechar={() => setCriar(null)} aoCriar={(id) => { setCriar(null); setEpoca(id); }} />;
  if (programa) return <EcraPrograma programaId={programa} aoFechar={() => setPrograma(null)} aoEditarRotina={props.aoEditarRotina} aoAbrirSessao={props.aoAbrirSessao} />;
  if (epoca) return <EcraEpoca epocaId={epoca} aoFechar={() => setEpoca(null)} aoAbrirPrograma={setPrograma} />;
  if (!programas || !epocas || !sessoes || !rotinas) return null;

  const ativo = programaAtivo(programas);
  const abas = (
    <div className="segmentos" role="tablist">
      {(['programas', 'epocas', 'rotinas'] as Vista[]).map((v) => (
        <button key={v} role="tab" aria-pressed={vista === v} aria-selected={vista === v} onClick={() => setVista(v)}>
          {v === 'programas' ? 'Programas' : v === 'epocas' ? 'Épocas' : 'Rotinas'}
        </button>
      ))}
    </div>
  );

  if (vista === 'rotinas') {
    return <Rotinas aoEditar={props.aoEditarRotina} aoAbrirSessao={props.aoAbrirSessao} topo={abas} />;
  }

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        {abas}
        {vista === 'programas' ? (
          <>
            <div className="linha entre">
              <h1 className="titulo-ecra">Programas</h1>
              <button className="botao" onClick={() => setCriar('programa')}>Criar Programa</button>
            </div>
            {programas.length === 0 && (
              <p className="lima">
                Um Programa é um bloco de várias semanas com um Objetivo: diz que Rotinas fazes em cada dia e como as séries, as reps e o RPE mudam de semana para semana, com Deloads. Toca em "Criar Programa" para partir de um modelo.
              </p>
            )}
            {programas.map((p) => {
              const pos = p.id === ativo?.id ? proximaSessao(p, sessoes) : null;
              const pr = progressoPrograma(p, sessoes);
              return (
                <button key={p.id} className="placa item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }} onClick={() => setPrograma(p.id)}>
                  <div className="linha entre">
                    <strong style={{ fontSize: '1.1875rem' }}>{p.nome}</strong>
                    <span className="ficha">{p.id === ativo?.id ? 'Ativo' : estadoPrograma(p)}</span>
                  </div>
                  <span className="lima pequeno">{NOMES_OBJETIVO[p.objetivo]} · {NOMES_NIVEL[p.nivel]} · {NOMES_DIVISAO_PROGRAMA[p.divisao]} · {p.dias.length} dias × {p.semanas.length} semanas</span>
                  <div className="faixa-semanas" aria-hidden="true">
                    {p.semanas.map((s, i) => <div key={i} className={`fase-semana fase-${s.fase}${pos?.semana === i ? ' atual' : ''}`}><span>{i + 1}</span></div>)}
                  </div>
                  {pos && <span className="pequeno">Semana {pos.semana + 1} · {NOMES_FASE[p.semanas[pos.semana].fase]} · {pr.feitas} de {pr.total} Sessões feitas</span>}
                </button>
              );
            })}
          </>
        ) : (
          <>
            <div className="linha entre">
              <h1 className="titulo-ecra">Épocas</h1>
              <button className="botao" onClick={() => setCriar('epoca')}>Criar Época</button>
            </div>
            {epocas.length === 0 && (
              <p className="lima">
                Uma Época junta vários Programas seguidos rumo a um objetivo e a uma data: por exemplo hipertrofia, depois força e um Pico para testar máximos, ou a preparação de uma prova Hyrox.
              </p>
            )}
            {epocas.map((e) => {
              const daEpoca = e.programas.map((id) => programas.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p);
              const datas = datasDaEpoca(daEpoca, { inicio: e.inicio, dataAlvo: e.dataAlvo });
              return (
                <button key={e.id} className="placa item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }} onClick={() => setEpoca(e.id)}>
                  <strong style={{ fontSize: '1.1875rem' }}>{e.nome}</strong>
                  <span className="lima pequeno">
                    {daEpoca.map((p) => p.nome).join(' → ') || 'Sem Programas'}
                  </span>
                  {datas.length > 0 && (
                    <span className="pequeno">{fmtData(datas[0].inicio)} a {fmtData(datas[datas.length - 1].fim)}{e.dataAlvo ? ' (data alvo)' : ''}</span>
                  )}
                </button>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}
