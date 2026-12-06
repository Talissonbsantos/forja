import { useState } from 'react';
import { db, novoId, type Cardio, type TipoCardio } from '../db';
import { deDataLocal, distanciaParaCampo, lerDistancia, MODALIDADES, modalidade, paraDataLocal, partesDuracao, problemas, ritmo } from '../cardio';
import { corTempera, fmtRpe } from '../logica';
import { IconeFechar } from '../Icones';

const ESCALA = [5, 6, 7, 8, 9, 10];

const inteiro = (t: string) => {
  const n = Number(t.replace(/\D/g, ''));
  return Number.isFinite(n) ? n : 0;
};

/** Formulário para registar ou editar uma Atividade de cardio. */
export function RegistoCardio(props: { atividade?: Cardio; tipoInicial?: TipoCardio; aoFechar: () => void }) {
  const a = props.atividade;
  const p = partesDuracao(a?.duracaoSeg ?? 0);
  const [tipo, setTipo] = useState<TipoCardio>(a?.tipo ?? props.tipoInicial ?? 'corrida');
  const [data, setData] = useState(paraDataLocal(a?.data ?? Date.now()));
  const [h, setH] = useState(a ? String(p.h || '') : '');
  const [min, setMin] = useState(a ? String(p.min || '') : '');
  const [seg, setSeg] = useState(a ? String(p.s || '') : '');
  const [dist, setDist] = useState(distanciaParaCampo(a?.distanciaM, a?.tipo ?? 'corrida'));
  const [fc, setFc] = useState(a?.fcMedia ? String(a.fcMedia) : '');
  const [rpe, setRpe] = useState<number | undefined>(a?.rpe);
  const [notas, setNotas] = useState(a?.notas ?? '');
  const [tentou, setTentou] = useState(false);
  const [confirmarApagar, setConfirmarApagar] = useState(false);

  const mod = modalidade(tipo);
  const duracaoSeg = inteiro(h) * 3600 + inteiro(min) * 60 + inteiro(seg);
  const distanciaM = mod.distancia ? lerDistancia(dist, tipo) : undefined;
  const fcMedia = fc.trim() ? inteiro(fc) : undefined;
  const rascunho: Cardio = {
    id: a?.id ?? novoId(),
    tipo,
    data: deDataLocal(data) ?? a?.data ?? Date.now(),
    duracaoSeg,
    distanciaM: distanciaM ?? undefined,
    fcMedia,
    rpe,
    notas: notas.trim() || undefined,
  };
  const erros = [...(distanciaM === null ? ['A distância não é um número válido.'] : []), ...problemas(rascunho)];
  const r = ritmo(rascunho);

  const mudarTipo = (t: TipoCardio) => {
    // Converte a distância já escrita para a unidade da nova modalidade.
    const m = mod.distancia ? lerDistancia(dist, tipo) : undefined;
    setTipo(t);
    setDist(m ? distanciaParaCampo(m, t) : '');
  };

  const guardar = async () => {
    setTentou(true);
    if (erros.length) return;
    await db.cardio.put(rascunho);
    props.aoFechar();
  };

  const apagar = async () => {
    if (a) await db.cardio.delete(a.id);
    props.aoFechar();
  };

  const campoDuracao = (rotulo: string, valor: string, mudar: (v: string) => void, max?: number) => (
    <label className="campo-duracao">
      <input className="num" inputMode="numeric" value={valor} placeholder="0" aria-label={rotulo}
        onChange={(e) => mudar(e.target.value.replace(/\D/g, '').slice(0, 2))}
        onBlur={() => max && inteiro(valor) > max && mudar(String(max))} />
      <span className="lima pequeno">{rotulo}</span>
    </label>
  );

  return (
    <div className="folha" role="dialog" aria-modal="true" aria-label={a ? 'Editar atividade de cardio' : 'Registar atividade de cardio'}>
      <div className="ecra">
        <div className="ecra-corpo">
          <div className="linha entre">
            <h1 className="titulo-ecra" style={{ fontSize: '1.75rem' }}>{a ? 'Editar cardio' : 'Registar cardio'}</h1>
            <button className="botao-icone botao" aria-label="Fechar" onClick={props.aoFechar}><IconeFechar /></button>
          </div>

          <div className="modalidades" role="group" aria-label="Modalidade">
            {MODALIDADES.map((m) => (
              <button key={m.id} aria-pressed={tipo === m.id} onClick={() => mudarTipo(m.id)}>{m.nome}</button>
            ))}
          </div>

          <label className="campo">Quando
            <input type="datetime-local" value={data} onChange={(e) => setData(e.target.value)} />
          </label>

          <div className="pilha" style={{ gap: 6 }}>
            <span className="lima pequeno">Duração</span>
            <div className="duracao">
              {campoDuracao('h', h, setH)}
              {campoDuracao('min', min, setMin, 59)}
              {campoDuracao('s', seg, setSeg, 59)}
            </div>
          </div>

          {mod.distancia && (
            <label className="campo">Distância ({mod.distancia}, opcional)
              <input className="num" inputMode="decimal" value={dist} placeholder={mod.distancia === 'km' ? '5,0' : '2000'} onChange={(e) => setDist(e.target.value)} />
            </label>
          )}

          {mod.ritmo && (
            <div className="aviso linha entre" aria-live="polite">
              <span className="lima">{mod.ritmo === 'km/h' ? 'Velocidade média' : 'Ritmo'}</span>
              <strong className="num" style={{ fontSize: '1.375rem' }}>{r ? r.texto : '—'}</strong>
            </div>
          )}

          <label className="campo">FC média (bpm, opcional)
            <input className="num" inputMode="numeric" value={fc} placeholder="145" onChange={(e) => setFc(e.target.value.replace(/\D/g, '').slice(0, 3))} />
          </label>

          <div className="pilha" style={{ gap: 6 }}>
            <span className="lima pequeno">RPE (opcional)</span>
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
          </div>

          <label className="campo">Notas
            <textarea rows={3} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Percurso, sensações, tempo…" />
          </label>

          {tentou && erros.length > 0 && <div className="aviso" role="alert">{erros[0]}</div>}

          <button className="botao botao-principal" onClick={guardar}>{a ? 'Guardar alterações' : 'Guardar atividade'}</button>
          {a && (confirmarApagar ? (
            <div className="linha">
              <button className="botao" style={{ flex: 1 }} onClick={() => setConfirmarApagar(false)}>Cancelar</button>
              <button className="botao botao-perigo" style={{ flex: 1 }} onClick={apagar}>Apagar de vez</button>
            </div>
          ) : (
            <button className="botao botao-perigo" onClick={() => setConfirmarApagar(true)}>Apagar atividade</button>
          ))}
        </div>
      </div>
    </div>
  );
}
