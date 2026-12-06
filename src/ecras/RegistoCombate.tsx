import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, novoId, type Combate, type ModalidadeCombate, type TipoCombate } from '../db';
import { deDataLocal, paraDataLocal, partesDuracao } from '../cardio';
import { fmtTempo, lerTempo } from '../circuitos';
import { MODALIDADES_COMBATE, nomeDoDrill, problemasCombate, tiposDe, tipoValido } from '../combate';
import { corTempera, fmtRpe } from '../logica';
import { IconeFechar } from '../Icones';
import { EscolherDrill } from './EscolherDrill';

const ESCALA = [5, 6, 7, 8, 9, 10];

const inteiro = (t: string) => {
  const n = Number(t.replace(/\D/g, ''));
  return Number.isFinite(n) ? n : 0;
};

/** Formulário para registar ou editar uma Sessão de combate. `inicial` vem do temporizador de rondas. */
export function RegistoCombate(props: { combate?: Combate; inicial?: Partial<Combate>; aoFechar: () => void }) {
  const a = props.combate ?? props.inicial;
  const drills = useLiveQuery(() => db.drills.toArray()) ?? [];
  const p = partesDuracao(a?.duracaoSeg ?? 0);
  const [modalidade, setModalidade] = useState<ModalidadeCombate>(a?.modalidade ?? 'muaythai');
  const [tipo, setTipo] = useState<TipoCombate>(a?.tipo ?? 'aula');
  const [data, setData] = useState(paraDataLocal(a?.data ?? Date.now()));
  const [h, setH] = useState(a?.duracaoSeg ? String(p.h || '') : '');
  const [min, setMin] = useState(a?.duracaoSeg ? String(p.min || '') : '');
  const [seg, setSeg] = useState(a?.duracaoSeg ? String(p.s || '') : '');
  const [rondas, setRondas] = useState(a?.rondas != null ? String(a.rondas) : '');
  const [ronda, setRonda] = useState(a?.rondaSeg ? fmtTempo(a.rondaSeg) : '');
  const [lista, setLista] = useState<string[]>(a?.drills ?? []);
  const [rpe, setRpe] = useState<number | undefined>(a?.rpe);
  const [notas, setNotas] = useState(a?.notas ?? '');
  const [escolher, setEscolher] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [confirmarApagar, setConfirmarApagar] = useState(false);

  const rondaSeg = ronda.trim() ? lerTempo(ronda) : undefined;
  const rascunho: Combate = {
    id: props.combate?.id ?? novoId(),
    modalidade,
    tipo: tipoValido(modalidade, tipo),
    data: deDataLocal(data) ?? a?.data ?? Date.now(),
    duracaoSeg: inteiro(h) * 3600 + inteiro(min) * 60 + inteiro(seg),
    rondas: rondas.trim() ? inteiro(rondas) : undefined,
    rondaSeg: rondaSeg ?? undefined,
    descansoSeg: rondas.trim() ? a?.descansoSeg : undefined,
    drills: lista.length ? lista : undefined,
    rpe,
    notas: notas.trim() || undefined,
  };
  const erros = [...(rondaSeg === null ? ['A duração da ronda deve ser m:ss, por exemplo 3:00.'] : []), ...problemasCombate(rascunho)];

  const guardar = async () => {
    setTentou(true);
    if (erros.length) return;
    await db.combate.put(rascunho);
    props.aoFechar();
  };

  const apagar = async () => {
    if (props.combate) await db.combate.delete(props.combate.id);
    props.aoFechar();
  };

  if (escolher) return <EscolherDrill modalidade={modalidade} selecionados={lista} aoMudar={setLista} aoFechar={() => setEscolher(false)} />;

  const campoDuracao = (rotulo: string, valor: string, mudar: (v: string) => void, max?: number) => (
    <label className="campo-duracao">
      <input className="num" inputMode="numeric" value={valor} placeholder="0" aria-label={rotulo}
        onChange={(e) => mudar(e.target.value.replace(/\D/g, '').slice(0, 2))}
        onBlur={() => max && inteiro(valor) > max && mudar(String(max))} />
      <span className="lima pequeno">{rotulo}</span>
    </label>
  );

  return (
    <div className="folha" role="dialog" aria-modal="true" aria-label={props.combate ? 'Editar sessão de combate' : 'Registar sessão de combate'}>
      <div className="ecra">
        <div className="ecra-corpo">
          <div className="linha entre">
            <h1 className="titulo-ecra" style={{ fontSize: '1.75rem' }}>{props.combate ? 'Editar sessão' : 'Registar sessão'}</h1>
            <button className="botao-icone botao" aria-label="Fechar" onClick={props.aoFechar}><IconeFechar /></button>
          </div>

          <div className="modalidades" role="group" aria-label="Modalidade">
            {MODALIDADES_COMBATE.map((m) => (
              <button key={m.id} aria-pressed={modalidade === m.id} onClick={() => setModalidade(m.id)}>{m.nome}</button>
            ))}
          </div>

          <div className="pilha" style={{ gap: 6 }}>
            <span className="lima pequeno">Tipo de sessão</span>
            <div className="modalidades" role="group" aria-label="Tipo de sessão">
              {tiposDe(modalidade).map((t) => (
                <button key={t.id} aria-pressed={tipoValido(modalidade, tipo) === t.id} onClick={() => setTipo(t.id)}>{t.nome}</button>
              ))}
            </div>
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

          <div className="grelha-campos">
            <label className="campo">Rondas (opcional)
              <input className="num" inputMode="numeric" value={rondas} placeholder="5" onChange={(e) => setRondas(e.target.value.replace(/\D/g, '').slice(0, 3))} />
            </label>
            <label className="campo">Cada ronda (m:ss)
              <input className="num" inputMode="numeric" value={ronda} placeholder="3:00" onChange={(e) => setRonda(e.target.value)} />
            </label>
          </div>

          <div className="pilha" style={{ gap: 6 }}>
            <span className="lima pequeno">Drills (opcional)</span>
            {lista.length > 0 && (
              <div className="fichas">
                {lista.map((id) => <span key={id} className="ficha">{nomeDoDrill(drills, id)}</span>)}
              </div>
            )}
            <button className="botao" style={{ alignSelf: 'flex-start' }} onClick={() => setEscolher(true)}>{lista.length ? 'Mudar Drills' : 'Escolher Drills'}</button>
          </div>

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
            <textarea rows={3} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="O que correu bem, o que treinar a seguir, parceiro…" />
          </label>

          {tentou && erros.length > 0 && <div className="aviso" role="alert">{erros[0]}</div>}

          <button className="botao botao-principal" onClick={guardar}>{props.combate ? 'Guardar alterações' : 'Guardar sessão'}</button>
          {props.combate && (confirmarApagar ? (
            <div className="linha">
              <button className="botao" style={{ flex: 1 }} onClick={() => setConfirmarApagar(false)}>Cancelar</button>
              <button className="botao botao-perigo" style={{ flex: 1 }} onClick={apagar}>Apagar de vez</button>
            </div>
          ) : (
            <button className="botao botao-perigo" onClick={() => setConfirmarApagar(true)}>Apagar sessão</button>
          ))}
        </div>
      </div>
    </div>
  );
}
