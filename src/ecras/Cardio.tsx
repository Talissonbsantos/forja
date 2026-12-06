import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Cardio as Atividade, type TipoCardio } from '../db';
import { fmtDistancia, fmtDuracao, fmtHoras, fmtRitmo, historicoRitmo, MODALIDADES, modalidade, recordesCardio, ritmo, totaisSemanais } from '../cardio';
import { corTempera, fmtRpe } from '../logica';
import { Grafico } from './Grafico';
import { RegistoCardio } from './RegistoCardio';

type Metrica = 'distancia' | 'tempo';

const fmtDia = (t: number) => new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' });
const fmtSemana = (t: number) => `Semana de ${new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' })}`;
const fmtKm = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');

/** Resumo de uma linha: "8,2 km · 45:00". */
const resumo = (c: Atividade) => [c.distanciaM ? fmtDistancia(c.distanciaM, c.tipo) : null, fmtDuracao(c.duracaoSeg)].filter(Boolean).join(' · ');

export function Cardio() {
  const lista = useLiveQuery(() => db.cardio.orderBy('data').reverse().toArray());
  const [filtro, setFiltro] = useState<TipoCardio | ''>('');
  const [metrica, setMetrica] = useState<Metrica>('distancia');
  const [aEditar, setAEditar] = useState<Atividade | 'nova' | null>(null);
  if (!lista) return null;

  const usados = MODALIDADES.filter((m) => lista.some((c) => c.tipo === m.id));
  const tipo = filtro && usados.some((m) => m.id === filtro) ? filtro : '';
  const doFiltro = tipo ? lista.filter((c) => c.tipo === tipo) : lista;
  const semanas = totaisSemanais(lista, 12, new Date(), tipo || undefined);
  const atual = semanas[semanas.length - 1];
  const pontosSemana = semanas.map((s) => ({ data: s.inicio, valor: metrica === 'distancia' ? s.distanciaM / 1000 : s.duracaoSeg / 60 }));
  const temSemanas = semanas.some((s) => s.atividades > 0);

  // Ritmo: a modalidade escolhida ou, em "Todas", a última feita com distância.
  const tipoRitmo = tipo || lista.find((c) => ritmo(c))?.tipo;
  const modRitmo = tipoRitmo ? modalidade(tipoRitmo) : null;
  const pontosRitmo = tipoRitmo ? historicoRitmo(lista, tipoRitmo).slice(-30) : [];
  const recs = tipoRitmo ? recordesCardio(lista, tipoRitmo) : {};
  const fmtR = (v: number) => (modRitmo?.ritmo ? fmtRitmo(v, modRitmo.ritmo) : String(v));
  const eixoR = (v: number) => (modRitmo?.ritmo === 'km/h' ? fmtKm(v) : fmtDuracao(v));

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <h1 className="titulo-ecra">Cardio</h1>
        <button className="botao botao-principal" onClick={() => setAEditar('nova')}>Registar atividade</button>

        {lista.length === 0 && (
          <p className="lima">Regista aqui corridas, bicicleta, remo, natação e outras atividades. Os totais por semana e o ritmo aparecem depois da primeira.</p>
        )}

        {usados.length > 1 && (
          <label className="campo">Modalidade
            <select value={tipo} onChange={(e) => setFiltro(e.target.value as TipoCardio | '')}>
              <option value="">Todas</option>
              {usados.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </label>
        )}

        {lista.length > 0 && (
          <section className="placa">
            <h2 className="subtitulo">Esta semana</h2>
            <div className="totais">
              <div><span className="num">{fmtKm(atual.distanciaM / 1000)}</span><span className="lima pequeno">km</span></div>
              <div><span className="num">{fmtHoras(atual.duracaoSeg)}</span><span className="lima pequeno">tempo</span></div>
              <div><span className="num">{atual.atividades}</span><span className="lima pequeno">{atual.atividades === 1 ? 'atividade' : 'atividades'}</span></div>
            </div>
          </section>
        )}

        {temSemanas && (
          <section className="placa">
            <h2 className="subtitulo">Por semana</h2>
            <div className="segmentos" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }} role="group" aria-label="Métrica">
              <button aria-pressed={metrica === 'distancia'} onClick={() => setMetrica('distancia')}>Distância</button>
              <button aria-pressed={metrica === 'tempo'} onClick={() => setMetrica('tempo')}>Tempo</button>
            </div>
            <Grafico
              key={`${metrica}-${tipo}`}
              pontos={pontosSemana}
              forma="barras"
              formatar={metrica === 'distancia' ? (v) => `${fmtKm(v)} km` : (v) => fmtHoras(v * 60)}
              formatarEixo={metrica === 'distancia' ? fmtKm : (v) => `${Math.round(v)}′`}
              formatarData={fmtSemana}
              descricao={`${metrica === 'distancia' ? 'Distância' : 'Tempo'} por semana nas últimas 12 semanas${tipo ? `, ${modalidade(tipo).nome}` : ''}`}
            />
            <span className="lima pequeno">Últimas 12 semanas, de segunda a domingo.</span>
          </section>
        )}

        {modRitmo?.ritmo && pontosRitmo.length > 0 && (
          <section className="placa">
            <h2 className="subtitulo">{modRitmo.ritmo === 'km/h' ? 'Velocidade' : 'Ritmo'}: {modRitmo.nome}</h2>
            <Grafico
              key={`ritmo-${tipoRitmo}`}
              pontos={pontosRitmo}
              formatar={fmtR}
              formatarEixo={eixoR}
              descricao={`${modRitmo.ritmo === 'km/h' ? 'Velocidade média' : 'Ritmo médio'} de ${modRitmo.nome} por atividade${modRitmo.ritmo === 'km/h' ? '' : '; mais baixo é mais rápido'}`}
            />
            {modRitmo.ritmo !== 'km/h' && <span className="lima pequeno">Mais baixo é mais rápido.</span>}
            <h3 className="pequeno" style={{ fontWeight: 700 }}>Recordes</h3>
            <div className="recordes">
              {([
                ['melhorRitmo', modRitmo.ritmo === 'km/h' ? 'Mais rápida' : 'Melhor ritmo', (c: Atividade) => ritmo(c)!.texto],
                ['maiorDistancia', 'Maior distância', (c: Atividade) => fmtDistancia(c.distanciaM ?? 0, c.tipo)],
                ['maisLonga', 'Mais longa', (c: Atividade) => fmtDuracao(c.duracaoSeg)],
              ] as const).map(([k, nome, fmt]) => {
                const c = recs[k];
                if (!c) return null;
                return (
                  <button key={k} className="recorde" onClick={() => setAEditar(c)}>
                    <span className="num" style={{ fontSize: '1.0625rem', fontWeight: 800, whiteSpace: 'nowrap' }}>{fmt(c)}</span>
                    <span className="lima pequeno">{nome}</span>
                    <span className="lima pequeno">{fmtDia(c.data)}</span>
                  </button>
                );
              })}
            </div>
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
                      <strong>{modalidade(c.tipo).nome}</strong>
                      <span className="lima pequeno">
                        {fmtDia(c.data)}{c.fcMedia ? `, ${c.fcMedia} bpm` : ''}
                      </span>
                    </div>
                    <span className="linha" style={{ gap: 8 }}>
                      <span className="pilha num pequeno" style={{ gap: 2, alignItems: 'flex-end', whiteSpace: 'nowrap' }}>
                        <span style={{ fontWeight: 700 }}>{resumo(c)}</span>
                        {ritmo(c) && <span className="lima">{ritmo(c)!.texto}</span>}
                      </span>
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

      {aEditar && (
        <RegistoCardio
          atividade={aEditar === 'nova' ? undefined : aEditar}
          tipoInicial={tipo || lista[0]?.tipo}
          aoFechar={() => setAEditar(null)}
        />
      )}
    </div>
  );
}
