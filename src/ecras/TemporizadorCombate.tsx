import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Combate, type ModalidadeCombate, type TipoCombate } from '../db';
import { fmtTempo, lerTempo, PREPARACAO_SEG } from '../circuitos';
import { duracaoPrevistaSeg, estadoTemporizador, fecharTemporizador, MODALIDADES_COMBATE, modalidadeCombate, nomeDoDrill, tiposDe, tipoValido, type ConfigRondas } from '../combate';
import { prepararSom } from '../som';
import { IconeFechar } from '../Icones';
import { useAgora, useEcraLigado } from './Sessao';
import { RelogioRondas, useSinaisRondas } from './RelogioRondas';
import { EscolherDrill } from './EscolherDrill';
import { RegistoCombate } from './RegistoCombate';

/** Temporizador guardado no iPhone, para continuar se a app fechar a meio. */
export interface EstadoTemporizador extends ConfigRondas {
  modalidade: ModalidadeCombate;
  tipo: TipoCombate;
  drills: string[];
  inicio?: number;
  pausadoEm?: number;
  pausaMs?: number;
}

const CHAVE = 'forja:temporizador';
const CHAVE_ULTIMO = 'forja:temporizador-ultimo';

const ler = (chave: string): EstadoTemporizador | null => {
  try {
    const t = localStorage.getItem(chave);
    return t ? (JSON.parse(t) as EstadoTemporizador) : null;
  } catch {
    return null;
  }
};
const escrever = (chave: string, v: EstadoTemporizador | null) => {
  try {
    if (v) localStorage.setItem(chave, JSON.stringify(v));
    else localStorage.removeItem(chave);
  } catch { /* sem armazenamento local */ }
};

/** Há um temporizador a decorrer (ou em pausa)? */
export const temporizadorEmCurso = () => ler(CHAVE)?.inicio != null;

const padrao = (m: ModalidadeCombate): EstadoTemporizador => {
  const x = modalidadeCombate(m);
  return { modalidade: m, tipo: m === 'bjj' ? 'rolo' : 'saco', drills: [], rondas: x.rondas, rondaSeg: x.rondaSeg, descansoSeg: x.descansoSeg };
};

const RONDAS_RAPIDAS = [120, 180, 300, 360];
const DESCANSOS_RAPIDOS = [30, 60, 120];

/** Temporizador de rondas solto (fora de uma Rotina). No fim abre o registo já preenchido. */
export function TemporizadorCombate(props: { aoFechar: () => void }) {
  const drills = useLiveQuery(() => db.drills.toArray()) ?? [];
  const [t, setT] = useState<EstadoTemporizador>(() => ler(CHAVE) ?? ler(CHAVE_ULTIMO) ?? padrao('muaythai'));
  const [registo, setRegisto] = useState<Partial<Combate> | null>(null);
  const [escolher, setEscolher] = useState(false);
  const [textoRonda, setTextoRonda] = useState<string | null>(null);
  const [textoDescanso, setTextoDescanso] = useState<string | null>(null);
  const aCorrer = t.inicio != null;
  const pausado = t.pausadoEm != null;
  const agora = useAgora(aCorrer);
  const { estado } = estadoTemporizador(t, t, agora);
  useEcraLigado();
  useSinaisRondas(estado, t.rondaSeg, pausado);

  const mudar = (x: Partial<EstadoTemporizador>) => {
    const novo = { ...t, ...x };
    setT(novo);
    escrever(CHAVE, novo.inicio != null ? novo : null);
    if (novo.inicio == null) escrever(CHAVE_ULTIMO, novo);
  };

  const acabar = (porTempo: boolean) => {
    const r = fecharTemporizador(t, t, Date.now(), porTempo);
    escrever(CHAVE, null);
    setRegisto({
      modalidade: t.modalidade,
      tipo: t.tipo,
      data: t.inicio ?? Date.now(),
      duracaoSeg: r.duracaoSeg,
      rondas: r.rondas,
      rondaSeg: t.rondaSeg,
      descansoSeg: t.descansoSeg,
      drills: t.drills,
    });
    setT({ ...t, inicio: undefined, pausadoEm: undefined, pausaMs: undefined });
  };

  // O relógio chegou ao fim da última ronda.
  useEffect(() => {
    if (estado.fase === 'fim' && aCorrer) acabar(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.fase, aCorrer]);

  if (registo) return <RegistoCombate inicial={registo} aoFechar={props.aoFechar} />;
  if (escolher) return <EscolherDrill modalidade={t.modalidade} selecionados={t.drills} aoMudar={(ids) => mudar({ drills: ids })} aoFechar={() => setEscolher(false)} />;

  const escolhaRapida = (valores: number[], atual: number, aoEscolher: (v: number) => void, rotulo: string) => (
    <div className="segmentos" style={{ gridTemplateColumns: `repeat(${valores.length}, minmax(0, 1fr))` }} role="group" aria-label={rotulo}>
      {valores.map((v) => <button key={v} aria-pressed={atual === v} onClick={() => aoEscolher(v)}>{fmtTempo(v)}</button>)}
    </div>
  );

  return (
    <div className="sessao folha" style={{ overflow: 'hidden' }}>
      <div className="sessao-topo">
        <div className="linha entre">
          <button className="botao botao-icone" aria-label="Fechar" onClick={() => { if (aCorrer) acabar(false); else props.aoFechar(); }}><IconeFechar /></button>
          <span className="lima" style={{ fontSize: '0.9375rem', fontWeight: 600 }}>Temporizador de rondas</span>
          <span style={{ width: 44 }} />
        </div>
      </div>

      <div className="sessao-series" style={{ gap: 14 }}>
        {aCorrer ? (
          <>
            <span className="lima" style={{ textAlign: 'center', fontWeight: 600 }}>{modalidadeCombate(t.modalidade).nome}, {tiposDe(t.modalidade).find((x) => x.id === t.tipo)?.nome}</span>
            <RelogioRondas estado={estado} cfg={t} pausado={pausado} />
            {t.drills.length > 0 && (
              <div className="pilha" style={{ gap: 4 }}>
                <span className="lima pequeno">Drills</span>
                <div className="fichas">{t.drills.map((id) => <span key={id} className="ficha">{nomeDoDrill(drills, id)}</span>)}</div>
              </div>
            )}
            <span className="lima pequeno" style={{ textAlign: 'center' }}>Os bips só tocam com a Forja aberta e o iPhone fora do modo silêncio.</span>
          </>
        ) : (
          <>
            <div className="modalidades" role="group" aria-label="Modalidade">
              {MODALIDADES_COMBATE.map((m) => (
                <button key={m.id} aria-pressed={t.modalidade === m.id} onClick={() => { const p = padrao(m.id); mudar({ ...p, drills: [] }); setTextoRonda(null); setTextoDescanso(null); }}>{m.nome}</button>
              ))}
            </div>
            <label className="campo">Tipo de sessão
              <select value={tipoValido(t.modalidade, t.tipo)} onChange={(e) => mudar({ tipo: e.target.value as TipoCombate })}>
                {tiposDe(t.modalidade).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
              </select>
            </label>

            <div className="pilha" style={{ gap: 4 }}>
              <span className="lima pequeno">Rondas</span>
              <div className="passador">
                <button aria-label="Menos rondas" onClick={() => mudar({ rondas: Math.max(1, t.rondas - 1) })}>−</button>
                <span className="valor" aria-live="polite">{t.rondas}</span>
                <button aria-label="Mais rondas" onClick={() => mudar({ rondas: Math.min(30, t.rondas + 1) })}>+</button>
              </div>
            </div>

            <div className="pilha" style={{ gap: 6 }}>
              <span className="lima pequeno">Cada ronda</span>
              {escolhaRapida(RONDAS_RAPIDAS, t.rondaSeg, (v) => { mudar({ rondaSeg: v }); setTextoRonda(null); }, 'Duração da ronda')}
              <label className="campo">Outra (m:ss)
                <input className="num" inputMode="numeric" value={textoRonda ?? fmtTempo(t.rondaSeg)} onChange={(e) => setTextoRonda(e.target.value)}
                  onBlur={() => { const v = textoRonda == null ? null : lerTempo(textoRonda); if (v && v > 0) mudar({ rondaSeg: v }); setTextoRonda(null); }} />
              </label>
            </div>

            <div className="pilha" style={{ gap: 6 }}>
              <span className="lima pequeno">Descanso entre rondas</span>
              {escolhaRapida(DESCANSOS_RAPIDOS, t.descansoSeg, (v) => { mudar({ descansoSeg: v }); setTextoDescanso(null); }, 'Descanso')}
              <label className="campo">Outro (m:ss)
                <input className="num" inputMode="numeric" value={textoDescanso ?? fmtTempo(t.descansoSeg)} onChange={(e) => setTextoDescanso(e.target.value)}
                  onBlur={() => { const v = textoDescanso == null ? null : lerTempo(textoDescanso); if (v != null) mudar({ descansoSeg: v }); setTextoDescanso(null); }} />
              </label>
            </div>

            <div className="pilha" style={{ gap: 6 }}>
              <span className="lima pequeno">Drills (opcional)</span>
              {t.drills.length > 0 && <div className="fichas">{t.drills.map((id) => <span key={id} className="ficha">{nomeDoDrill(drills, id)}</span>)}</div>}
              <button className="botao" style={{ alignSelf: 'flex-start' }} onClick={() => setEscolher(true)}>{t.drills.length ? 'Mudar Drills' : 'Escolher Drills'}</button>
            </div>
          </>
        )}
      </div>

      <div className="controlos">
        {aCorrer ? (
          <div className="linha">
            <button className="botao" style={{ flex: 1, background: 'var(--aco)' }} onClick={() => mudar(pausado ? { pausadoEm: undefined, pausaMs: (t.pausaMs ?? 0) + (Date.now() - t.pausadoEm!) } : { pausadoEm: Date.now() })}>
              {pausado ? 'Retomar' : 'Pausar'}
            </button>
            <button className="botao" style={{ flex: 1, background: 'var(--aco)' }} onClick={() => acabar(false)}>Terminar</button>
          </div>
        ) : (
          <>
            <span className="lima" style={{ textAlign: 'center' }}>Total: <strong className="num">{fmtTempo(duracaoPrevistaSeg(t))}</strong></span>
            <button className="botao botao-principal" onClick={() => { prepararSom(); mudar({ inicio: Date.now() + PREPARACAO_SEG * 1000, pausaMs: 0, pausadoEm: undefined }); }}>Começar</button>
          </>
        )}
      </div>
    </div>
  );
}
