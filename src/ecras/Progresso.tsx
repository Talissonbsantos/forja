import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { contarSeries, duracao, fmtKg, nomeDoExercicio, volumeSessao } from '../logica';
import { fmtRecorde, GAMA_SEMANAL, historicoExercicio, inicioDaSemana, NOMES_RECORDE, recordesAtuais, seriesPorMusculo, type TipoRecorde } from '../progresso';
import { Grafico } from './Grafico';
import { fmtTempo, historicoBlocos, nomeDoBloco, resumoFormato } from '../circuitos';
import { IconeSeguinte, IconeVoltar } from '../Icones';

const METRICAS: { id: TipoRecorde; nome: string }[] = [
  { id: 'e1rm', nome: '1RM estimada' },
  { id: 'carga', nome: 'Carga máx.' },
  { id: 'volume', nome: 'Volume' },
];

const fmtVolume = (v: number) => `${fmtKg(Math.round(v))} kg`;

export function Progresso(props: { aoVerSessao: (id: string) => void }) {
  const sessoes = useLiveQuery(() => db.sessoes.orderBy('inicio').reverse().toArray());
  const exercicios = useLiveQuery(() => db.exercicios.toArray());
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [metrica, setMetrica] = useState<TipoRecorde>('e1rm');
  const [semanaAtras, setSemanaAtras] = useState(0);
  if (!sessoes || !exercicios) return null;
  const terminadas = sessoes.filter((s) => s.fim);

  // Exercícios já feitos, do mais recente para o mais antigo.
  const feitos = [...new Set(terminadas.flatMap((s) => s.exercicios.filter((e) => e.series.some((x) => x.tipo !== 'aquecimento')).map((e) => e.exercicioId)))];
  const exId = escolhido && feitos.includes(escolhido) ? escolhido : feitos[0];
  const hist = exId ? historicoExercicio(terminadas, exId) : [];
  const recs = exId ? recordesAtuais(hist, exId) : [];
  const pontos = hist
    .map((p) => ({ data: p.data, valor: metrica === 'e1rm' ? p.e1rm : metrica === 'carga' ? p.cargaMax : p.volume }))
    .filter((p): p is { data: number; valor: number } => p.valor != null);

  const segunda = inicioDaSemana();
  segunda.setDate(segunda.getDate() - 7 * semanaAtras);
  const porMusculo = seriesPorMusculo(terminadas, exercicios, segunda);
  const maxBarra = Math.max(GAMA_SEMANAL.max + 4, ...porMusculo.map((m) => m.series));
  const fimSemana = new Date(segunda.getTime() + 6 * 86400_000);
  const nomeSemana = semanaAtras === 0 ? 'Esta semana' : semanaAtras === 1 ? 'Semana passada' :
    `${segunda.toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })} a ${fimSemana.toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })}`;

  const blocos = historicoBlocos(terminadas);
  const volumes = terminadas.filter((s) => contarSeries(s) > 0).slice(0, 16).reverse().map((s) => ({ data: s.inicio, valor: volumeSessao(s) }));

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <h1 className="titulo-ecra">Progresso</h1>
        {terminadas.length === 0 && <p className="lima">Ainda não terminaste nenhuma Sessão. Os gráficos e os recordes aparecem aqui depois da primeira.</p>}

        {exId && (
          <section className="placa">
            <h2 className="subtitulo">Por exercício</h2>
            <label className="campo">Exercício
              <select value={exId} onChange={(e) => setEscolhido(e.target.value)}>
                {feitos.map((id) => <option key={id} value={id}>{nomeDoExercicio(exercicios, id)}</option>)}
              </select>
            </label>
            <div className="segmentos" role="group" aria-label="Métrica">
              {METRICAS.map((m) => (
                <button key={m.id} aria-pressed={metrica === m.id} onClick={() => setMetrica(m.id)}>{m.nome}</button>
              ))}
            </div>
            <Grafico
              key={`${exId}-${metrica}`}
              pontos={pontos}
              formatar={metrica === 'volume' ? fmtVolume : undefined}
              descricao={`${METRICAS.find((m) => m.id === metrica)!.nome} de ${nomeDoExercicio(exercicios, exId)} ao longo do tempo`}
            />
            {metrica === 'e1rm' && <span className="lima pequeno">Fórmula de Epley, só com Séries até 10 repetições.</span>}
            <h3 className="pequeno" style={{ fontWeight: 700 }}>Recordes</h3>
            <div className="recordes">
              {recs.map((r) => (
                <button key={r.tipo} className="recorde" onClick={() => props.aoVerSessao(r.sessaoId)}>
                  <span className="num" style={{ fontSize: '1.0625rem', fontWeight: 800, whiteSpace: 'nowrap' }}>{fmtRecorde(r)}</span>
                  <span className="lima pequeno">{NOMES_RECORDE[r.tipo]}</span>
                  <span className="lima pequeno">{new Date(r.data).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {terminadas.length > 0 && (
          <section className="placa">
            <div className="linha entre">
              <h2 className="subtitulo">Séries por músculo</h2>
              <div className="linha" style={{ gap: 0 }}>
                <button className="botao botao-icone" aria-label="Semana anterior" onClick={() => setSemanaAtras(semanaAtras + 1)}><IconeVoltar /></button>
                <button className="botao botao-icone" aria-label="Semana seguinte" disabled={semanaAtras === 0} onClick={() => setSemanaAtras(semanaAtras - 1)}><IconeSeguinte /></button>
              </div>
            </div>
            <span className="lima pequeno">{nomeSemana}. Séries efetivas; a faixa marca {GAMA_SEMANAL.min} a {GAMA_SEMANAL.max} por semana, a gama habitual para hipertrofia.</span>
            {porMusculo.length === 0 && <p className="lima pequeno">Sem Sessões nesta semana.</p>}
            <div className="musculos">
              {porMusculo.map((m) => (
                <div key={m.musculo} className="musculo">
                  <span>{m.musculo}</span>
                  <div className="barra-musculo" aria-hidden="true">
                    <div className="faixa" style={{ left: `${(GAMA_SEMANAL.min / maxBarra) * 100}%`, width: `${((GAMA_SEMANAL.max - GAMA_SEMANAL.min) / maxBarra) * 100}%` }} />
                    <div className="enchimento" style={{ width: `${(m.series / maxBarra) * 100}%` }} />
                  </div>
                  <span className="num" style={{ textAlign: 'right', fontWeight: 700 }}>{m.series}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {volumes.length > 0 && (
          <section className="placa">
            <h2 className="subtitulo">Volume por Sessão</h2>
            <Grafico pontos={volumes} forma="barras" formatar={fmtVolume} descricao="Volume das últimas Sessões, em kg" />
          </section>
        )}

        {blocos.length > 0 && (
          <section className="placa">
            <h2 className="subtitulo">Circuitos e Hyrox</h2>
            {blocos.map((g) => {
              const melhor = g.resultados.reduce((m, r) => (r.pontuacao.menorMelhor ? r.pontuacao.valor < m.pontuacao.valor : r.pontuacao.valor > m.pontuacao.valor) ? r : m);
              const tempos = g.resultados
                .filter((r) => r.pontuacao.menorMelhor && r.pontuacao.valor < 1e6)
                .map((r) => ({ data: r.data, valor: r.pontuacao.valor }))
                .reverse();
              return (
                <div key={g.plano.id} className="pilha" style={{ gap: 6 }}>
                  <div className="linha entre">
                    <strong>{nomeDoBloco(g.plano)}</strong>
                    <span className="lima pequeno">{resumoFormato(g.plano)}</span>
                  </div>
                  <div className="pilha pequeno" style={{ gap: 2 }}>
                    <span>Último: <strong className="num">{g.resultados[0].pontuacao.texto}</strong></span>
                    <span>Melhor: <strong className="num">{melhor.pontuacao.texto}</strong></span>
                  </div>
                  {tempos.length >= 2 && (
                    <Grafico pontos={tempos} forma="linha" formatar={(v) => fmtTempo(v)} descricao={`Tempo de ${nomeDoBloco(g.plano)} ao longo do tempo; mais baixo é melhor`} />
                  )}
                </div>
              );
            })}
          </section>
        )}

        <h2 className="subtitulo">Histórico</h2>
        <div className="lista">
          {terminadas.map((s) => (
            <button key={s.id} className="item" onClick={() => props.aoVerSessao(s.id)}>
              <div className="pilha" style={{ gap: 2 }}>
                <strong>{s.nome}</strong>
                <span className="lima pequeno">
                  {new Date(s.inicio).toLocaleDateString('pt-PT', { weekday: 'short', day: 'numeric', month: 'short' })}, {duracao(s.inicio, s.fim)}
                </span>
              </div>
              <span className="num lima pequeno" style={{ textAlign: 'right' }}>
                {(s.blocos?.length ?? 0) > 0 && !contarSeries(s) ? `${s.blocos!.length} ${s.blocos!.length === 1 ? 'Bloco' : 'Blocos'}` : <>{contarSeries(s)} Séries<br />{fmtKg(Math.round(volumeSessao(s)))} kg</>}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
