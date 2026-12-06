import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Combate as Sessao, type ModalidadeCombate } from '../db';
import { fmtDuracao, fmtHoras } from '../cardio';
import { drillsMaisTreinados, MODALIDADES_COMBATE, modalidadeCombate, nomeDoDrill, nomeTipo, tempoPorTipo, totaisSemanaisCombate } from '../combate';
import { corTempera, fmtRpe } from '../logica';
import { Grafico } from './Grafico';
import { RegistoCombate } from './RegistoCombate';
import { TemporizadorCombate, temporizadorEmCurso } from './TemporizadorCombate';
import { EscolherDrill } from './EscolherDrill';

type Metrica = 'tempo' | 'rondas';

const fmtDia = (t: number) => new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' });
const fmtSemana = (t: number) => `Semana de ${new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' })}`;

/** "5 rondas · 1:05:00". */
const resumo = (c: Sessao) => [c.rondas ? `${c.rondas} ${c.rondas === 1 ? 'ronda' : 'rondas'}` : null, fmtDuracao(c.duracaoSeg)].filter(Boolean).join(' · ');

export function Combate() {
  const lista = useLiveQuery(() => db.combate.orderBy('data').reverse().toArray());
  const drills = useLiveQuery(() => db.drills.toArray()) ?? [];
  const [filtro, setFiltro] = useState<ModalidadeCombate | ''>('');
  const [metrica, setMetrica] = useState<Metrica>('tempo');
  const [aEditar, setAEditar] = useState<Sessao | 'nova' | null>(null);
  const [temporizador, setTemporizador] = useState(temporizadorEmCurso);
  const [biblioteca, setBiblioteca] = useState(false);
  if (!lista) return null;

  if (temporizador) return <TemporizadorCombate aoFechar={() => setTemporizador(false)} />;
  if (biblioteca) return <EscolherDrill aoFechar={() => setBiblioteca(false)} />;

  const usadas = MODALIDADES_COMBATE.filter((m) => lista.some((c) => c.modalidade === m.id));
  const modalidade = filtro && usadas.some((m) => m.id === filtro) ? filtro : '';
  const doFiltro = modalidade ? lista.filter((c) => c.modalidade === modalidade) : lista;
  const semanas = totaisSemanaisCombate(lista, 12, new Date(), modalidade || undefined);
  const atual = semanas[semanas.length - 1];
  const temSemanas = semanas.some((s) => s.sessoes > 0);
  const pontos = semanas.map((s) => ({ data: s.inicio, valor: metrica === 'tempo' ? s.duracaoSeg / 60 : s.rondas }));
  const desde = semanas[semanas.length - 4].inicio;
  const porTipo = tempoPorTipo(lista, desde, modalidade || undefined);
  const maisTreinados = drillsMaisTreinados(lista, desde, modalidade || undefined).slice(0, 6);

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <h1 className="titulo-ecra">Combate</h1>
        <button className="botao botao-principal" onClick={() => setTemporizador(true)}>Temporizador de rondas</button>
        <div className="linha">
          <button className="botao" style={{ flex: 1, background: 'var(--aco-polido)' }} onClick={() => setAEditar('nova')}>Registar sessão</button>
          <button className="botao" style={{ flex: 1, background: 'var(--aco-polido)' }} onClick={() => setBiblioteca(true)}>Drills</button>
        </div>

        {lista.length === 0 && (
          <p className="lima">Regista aqui os treinos de Muay Thai, BJJ e boxe. Usa o temporizador de rondas no saco, nas manoplas ou nos rolos; no fim, a sessão fica registada com as rondas feitas.</p>
        )}

        {usadas.length > 1 && (
          <label className="campo">Modalidade
            <select value={modalidade} onChange={(e) => setFiltro(e.target.value as ModalidadeCombate | '')}>
              <option value="">Todas</option>
              {usadas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </label>
        )}

        {lista.length > 0 && (
          <section className="placa">
            <h2 className="subtitulo">Esta semana</h2>
            <div className="totais">
              <div><span className="num">{atual.sessoes}</span><span className="lima pequeno">{atual.sessoes === 1 ? 'sessão' : 'sessões'}</span></div>
              <div><span className="num">{fmtHoras(atual.duracaoSeg)}</span><span className="lima pequeno">tempo</span></div>
              <div><span className="num">{atual.rondas}</span><span className="lima pequeno">rondas</span></div>
            </div>
          </section>
        )}

        {temSemanas && (
          <section className="placa">
            <h2 className="subtitulo">Por semana</h2>
            <div className="segmentos" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }} role="group" aria-label="Métrica">
              <button aria-pressed={metrica === 'tempo'} onClick={() => setMetrica('tempo')}>Tempo</button>
              <button aria-pressed={metrica === 'rondas'} onClick={() => setMetrica('rondas')}>Rondas</button>
            </div>
            <Grafico
              key={`${metrica}-${modalidade}`}
              pontos={pontos}
              forma="barras"
              formatar={metrica === 'tempo' ? (v) => fmtHoras(v * 60) : (v) => `${Math.round(v)} rondas`}
              formatarEixo={metrica === 'tempo' ? (v) => `${Math.round(v)}′` : (v) => String(Math.round(v))}
              formatarData={fmtSemana}
              descricao={`${metrica === 'tempo' ? 'Tempo' : 'Rondas'} por semana nas últimas 12 semanas${modalidade ? `, ${modalidadeCombate(modalidade).nome}` : ''}`}
            />
            <span className="lima pequeno">Últimas 12 semanas, de segunda a domingo.</span>
          </section>
        )}

        {porTipo.length > 0 && (
          <section className="placa">
            <h2 className="subtitulo">Últimas 4 semanas</h2>
            <div className="lista">
              {porTipo.map((x) => (
                <div key={x.tipo} className="item" style={{ minHeight: 44 }}>
                  <span>{nomeTipo(x.tipo)}</span>
                  <span className="lima num pequeno">{x.sessoes === 1 ? '1 sessão' : `${x.sessoes} sessões`}, {fmtHoras(x.duracaoSeg)}</span>
                </div>
              ))}
            </div>
            {maisTreinados.length > 0 && (
              <>
                <h3 className="pequeno" style={{ fontWeight: 700 }}>Drills mais treinados</h3>
                <div className="lista">
                  {maisTreinados.map((d) => (
                    <div key={d.drillId} className="item" style={{ minHeight: 44 }}>
                      <span>{nomeDoDrill(drills, d.drillId)}</span>
                      <span className="lima num pequeno">{d.vezes === 1 ? '1 vez' : `${d.vezes} vezes`}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        {doFiltro.length > 0 && (
          <>
            <h2 className="subtitulo">Histórico</h2>
            <div className="lista">
              {doFiltro.map((c) => {
                const cor = corTempera(c.rpe);
                return (
                  <button key={c.id} className="item" onClick={() => setAEditar(c)}>
                    <div className="pilha" style={{ gap: 2 }}>
                      <strong>{modalidadeCombate(c.modalidade).nome}</strong>
                      <span className="lima pequeno">{fmtDia(c.data)}, {nomeTipo(c.tipo)}</span>
                    </div>
                    <span className="linha" style={{ gap: 8 }}>
                      <span className="num pequeno" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{resumo(c)}</span>
                      {cor && c.rpe != null && (
                        <span className="dia pequeno" style={{ background: cor.fundo, color: cor.texto, width: 32, height: 32 }} aria-label={`RPE ${fmtRpe(c.rpe)}`}>{fmtRpe(c.rpe)}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {aEditar && <RegistoCombate combate={aEditar === 'nova' ? undefined : aEditar} inicial={aEditar === 'nova' && modalidade ? { modalidade } : undefined} aoFechar={() => setAEditar(null)} />}
    </div>
  );
}
