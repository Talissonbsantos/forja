import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFINICOES_PADRAO, type Divisao, type ModalidadeCombate, type NivelTreino, type Objetivo } from '../db';
import { IconeFechar } from '../Icones';
import { criarPrograma, DIVISOES, divisaoRecomendada, NOMES_DIVISAO_PROGRAMA, NOMES_MODALIDADE_CURTOS, rotinaCombate } from '../modelos';
import { DESCRICAO_NIVEL, DESCRICAO_OBJETIVO, minutosEstimados, NOMES_FASE, NOMES_NIVEL, NOMES_OBJETIVO } from '../periodizacao';

const OBJETIVOS = Object.keys(NOMES_OBJETIVO) as Objetivo[];
const NIVEIS = Object.keys(NOMES_NIVEL) as NivelTreino[];
const DIVISOES_LISTA: Divisao[] = ['corpo-inteiro', 'superior-inferior', 'ppl', 'por-musculo', 'personalizada'];
const MODALIDADES: ModalidadeCombate[] = ['muaythai', 'bjj', 'boxe', 'kickboxing'];

export function Passador(props: { valor: number; min: number; max: number; aoMudar: (n: number) => void; rotulo: string; unidade?: string }) {
  return (
    <div className="pilha" style={{ gap: 6 }}>
      <span className="lima pequeno">{props.rotulo}</span>
      <div className="passador">
        <button aria-label={`Menos ${props.rotulo}`} disabled={props.valor <= props.min} onClick={() => props.aoMudar(props.valor - 1)}>−</button>
        <span className="valor">{props.valor}{props.unidade ? <span className="lima" style={{ fontSize: '1rem', fontWeight: 600 }}> {props.unidade}</span> : null}</span>
        <button aria-label={`Mais ${props.rotulo}`} disabled={props.valor >= props.max} onClick={() => props.aoMudar(props.valor + 1)}>+</button>
      </div>
    </div>
  );
}

export function CriarPrograma(props: { aoFechar: () => void; aoCriar: (id: string) => void }) {
  const def = useLiveQuery(() => db.definicoes.get('definicoes')) ?? DEFINICOES_PADRAO;
  const biblioteca = useLiveQuery(() => db.exercicios.toArray());
  const perfil = def.perfil;
  const [objetivo, setObjetivo] = useState<Objetivo>('hipertrofia');
  const [nivel, setNivel] = useState<NivelTreino>('intermedio');
  const [dias, setDias] = useState<number | null>(null);
  const [divisao, setDivisao] = useState<Divisao | null>(null);
  const [semanas, setSemanas] = useState(6);
  const [pico, setPico] = useState(false);
  const [nome, setNome] = useState('');
  const [combate, setCombate] = useState<ModalidadeCombate | ''>('');
  const [diasCombate, setDiasCombate] = useState<number[]>([]);

  const nDias = dias ?? perfil?.diasPorSemana ?? 4;
  const div = divisao ?? divisaoRecomendada(nDias);
  const recomendada = divisaoRecomendada(nDias);

  const previa = useMemo(
    () => (biblioteca ? criarPrograma({ objetivo, nivel, divisao: div, diasPorSemana: nDias, semanas, pico, perfil }, biblioteca) : null),
    [biblioteca, objetivo, nivel, div, nDias, semanas, pico, perfil],
  );
  if (!biblioteca || !previa) return null;

  const minutos = perfil?.minutosPorSessao;
  const nomeRotina = (id: string) => previa.rotinas.find((r) => r.id === id);

  const criar = async () => {
    const { programa, rotinas } = criarPrograma({ nome, objetivo, nivel, divisao: div, diasPorSemana: nDias, semanas, pico, perfil }, biblioteca);
    if (combate && diasCombate.length) {
      const r = rotinaCombate(combate);
      rotinas.push(r);
      for (const d of diasCombate) if (programa.dias[d]) programa.dias[d].rotinas.push(r.id);
    }
    await db.transaction('rw', db.rotinas, db.programas, async () => {
      await db.rotinas.bulkAdd(rotinas);
      await db.programas.add(programa);
    });
    props.aoCriar(programa.id);
  };

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <div className="linha entre">
          <h1 className="titulo-ecra" style={{ fontSize: '1.75rem' }}>Novo Programa</h1>
          <button className="botao botao-icone" aria-label="Fechar" onClick={props.aoFechar}><IconeFechar /></button>
        </div>

        <section className="pilha">
          <h2 className="subtitulo">Objetivo</h2>
          <div className="modalidades">
            {OBJETIVOS.map((o) => <button key={o} aria-pressed={objetivo === o} onClick={() => setObjetivo(o)}>{NOMES_OBJETIVO[o]}</button>)}
          </div>
          <span className="lima pequeno">{DESCRICAO_OBJETIVO[objetivo]}</span>
        </section>

        <section className="pilha">
          <h2 className="subtitulo">Nível de treino</h2>
          <div className="segmentos">
            {NIVEIS.map((n) => <button key={n} aria-pressed={nivel === n} onClick={() => setNivel(n)}>{NOMES_NIVEL[n]}</button>)}
          </div>
          <span className="lima pequeno">{DESCRICAO_NIVEL[nivel]}</span>
        </section>

        <section className="pilha">
          <h2 className="subtitulo">Semana</h2>
          <div className="grelha-campos">
            <Passador rotulo="Dias de treino por semana" valor={nDias} min={1} max={7} aoMudar={(n) => { setDias(n); setDiasCombate((d) => d.filter((x) => x < n)); }} />
            <Passador rotulo="Duração em semanas" valor={semanas} min={1} max={16} aoMudar={setSemanas} />
          </div>
          <span className="lima pequeno">Divisão</span>
          <div className="lista">
            {DIVISOES_LISTA.map((d) => (
              <label key={d} className="item" style={{ alignItems: 'flex-start' }}>
                <span className="pilha" style={{ gap: 2 }}>
                  <strong>{NOMES_DIVISAO_PROGRAMA[d]}{d === recomendada ? <span className="ficha" style={{ marginLeft: 8 }}>Recomendada</span> : null}</strong>
                  <span className="lima pequeno">{d === 'personalizada' ? 'Dias vazios: escolhes tu as Rotinas de cada dia.' : DIVISOES[d].descricao}</span>
                </span>
                <input type="radio" name="divisao" checked={div === d} onChange={() => setDivisao(d)} style={{ width: 24, height: 24, flexShrink: 0 }} />
              </label>
            ))}
          </div>
          <label className="linha entre" style={{ minHeight: 'var(--toque)' }}>
            <span>Acabar com Pico (para um teste de máximos ou uma prova)</span>
            <input type="checkbox" checked={pico} onChange={(e) => setPico(e.target.checked)} style={{ width: 28, height: 28, flexShrink: 0 }} />
          </label>
        </section>

        <section className="pilha">
          <h2 className="subtitulo">Mais Sessões no mesmo dia</h2>
          <span className="lima pequeno">Ex.: força de manhã e luta à noite. Depois podes juntar a qualquer dia as Sessões que quiseres (3.ª, 4.ª…) no ecrã do Programa.</span>
          <label className="campo">Sessão de combate
            <select value={combate} onChange={(e) => setCombate(e.target.value as ModalidadeCombate | '')}>
              <option value="">Nenhuma</option>
              {MODALIDADES.map((m) => <option key={m} value={m}>{NOMES_MODALIDADE_CURTOS[m]}</option>)}
            </select>
          </label>
          {combate && (
            <div className="fichas">
              {Array.from({ length: nDias }, (_, d) => (
                <button key={d} className="ficha" aria-pressed={diasCombate.includes(d)} style={diasCombate.includes(d) ? { background: 'var(--grafite)', color: 'var(--aco)', border: 'none' } : { border: 'none' }}
                  onClick={() => setDiasCombate((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d].sort()))}>
                  Dia {d + 1}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="placa">
          <h2 className="subtitulo">Pré-visualização</h2>
          <div className="faixa-semanas" aria-label="Fases das semanas">
            {previa.programa.semanas.map((s, i) => (
              <div key={i} className={`fase-semana fase-${s.fase}`} title={NOMES_FASE[s.fase]}>
                <span>{i + 1}</span>
              </div>
            ))}
          </div>
          <span className="lima pequeno">
            {[...new Set(previa.programa.semanas.map((s) => NOMES_FASE[s.fase]))].join(', ')}
          </span>
          <div className="lista">
            {previa.programa.dias.map((d, i) => (
              <div key={i} className="item">
                <span>Dia {i + 1}</span>
                <span className="lima pequeno" style={{ textAlign: 'right' }}>
                  {[...d.rotinas.map((id) => nomeRotina(id)).filter(Boolean).map((r) => `${r!.nome} (~${minutosEstimados(r!)} min)`), ...(combate && diasCombate.includes(i) ? [NOMES_MODALIDADE_CURTOS[combate]] : [])].join(' + ') || 'Por escolher'}
                </span>
              </div>
            ))}
          </div>
          {minutos != null && previa.rotinas.some((r) => minutosEstimados(r) > minutos + 10) && (
            <div className="aviso">Algumas Rotinas passam os {minutos} min que indicaste no Perfil. Podes tirar exercícios depois, em Editar Rotina.</div>
          )}
          {perfil?.equipamento.length ? <span className="lima pequeno">Exercícios escolhidos com o equipamento do teu Perfil.</span> : null}
        </section>

        <label className="campo">Nome do Programa
          <input value={nome} placeholder={previa.programa.nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <button className="botao botao-principal" onClick={criar}>Criar Programa</button>
      </div>
    </div>
  );
}
