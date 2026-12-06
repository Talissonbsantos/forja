import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Rotina, type Sessao } from '../db';
import { comecarPrograma, iniciarSessao, iniciarSessaoDoPrograma } from '../acoes';
import { inserirDeload, NOMES_FASE, programaAtivo, progressoPrograma, proximaSessao, sugerirDeload } from '../periodizacao';
import { contarSeries, corTempera, duracao, fmtRpe, seriesEfetivas } from '../logica';
import { inicioDaSemana } from '../progresso';
import { blocoFeito, exerciciosDoBloco } from '../circuitos';

const DIAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

function rpeMedio(s: Sessao) {
  const rpes = [...s.exercicios.flatMap((e) => seriesEfetivas(e.series)).map((x) => x.rpe), ...(s.blocos ?? []).map((b) => b.rpe)].filter((r): r is number => r != null);
  return rpes.length ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 2) / 2 : undefined;
}

/** "12 Séries" ou "12 Séries e 1 Bloco". */
function resumoRegisto(s: Sessao) {
  const n = contarSeries(s);
  const b = (s.blocos ?? []).filter(blocoFeito).length;
  const series = n === 1 ? '1 Série' : `${n} Séries`;
  const blocos = b === 1 ? '1 Bloco' : `${b} Blocos`;
  return b && !n ? blocos : b ? `${series} e ${blocos}` : series;
}

/** A Rotina feita há mais tempo (ou nunca feita) é a sugestão de hoje, até haver Programas. */
function sugestao(rotinas: Rotina[], sessoes: Sessao[]) {
  const ultima = (r: Rotina) => Math.max(0, ...sessoes.filter((s) => s.rotinaId === r.id && s.fim).map((s) => s.inicio));
  return [...rotinas].sort((a, b) => ultima(a) - ultima(b) || a.criadaEm - b.criadaEm)[0];
}

export function Hoje(props: {
  ativa: Sessao | null;
  aoAbrirSessao: () => void;
  aoEditarRotina: (id: string) => void;
  aoVerSessao: (id: string) => void;
  aoAbrirPrograma: (id: string) => void;
}) {
  const rotinas = useLiveQuery(() => db.rotinas.toArray());
  const sessoes = useLiveQuery(() => db.sessoes.toArray());
  const cardio = useLiveQuery(() => db.cardio.toArray());
  const combate = useLiveQuery(() => db.combate.toArray());
  const programas = useLiveQuery(() => db.programas.toArray());
  const epocas = useLiveQuery(() => db.epocas.toArray());
  const exercicios = useLiveQuery(() => db.exercicios.toArray());
  if (!rotinas || !sessoes || !cardio || !combate || !programas || !epocas || !exercicios) return null;

  // Programa ativo: a próxima Sessão pela ordem do Programa.
  const programa = programaAtivo(programas);
  const pos = programa ? proximaSessao(programa, sessoes) : null;
  const rotinaPrograma = programa && pos ? rotinas.find((r) => r.id === programa.dias[pos.dia].rotinas[pos.turno]) : undefined;
  const deload = programa ? sugerirDeload(programa, rotinas, sessoes) : null;
  const nomeEx = (id: string) => exercicios.find((e) => e.id === id)?.nome ?? id;
  // Quando o Programa acaba, a Época propõe o seguinte.
  const epoca = programa ? epocas.find((e) => e.programas.includes(programa.id)) : undefined;
  const seguinte = epoca && programa
    ? programas.find((p) => p.id === epoca.programas[epoca.programas.indexOf(programa.id) + 1] && !p.iniciadoEm)
    : undefined;
  const ultimoTerminado = !programa
    ? programas.filter((p) => p.terminadoEm).sort((a, b) => b.terminadoEm! - a.terminadoEm!)[0]
    : undefined;
  const epocaUltimo = ultimoTerminado ? epocas.find((e) => e.programas.includes(ultimoTerminado.id)) : undefined;
  const seguinteDoUltimo = epocaUltimo && ultimoTerminado
    ? programas.find((p) => p.id === epocaUltimo.programas[epocaUltimo.programas.indexOf(ultimoTerminado.id) + 1] && !p.iniciadoEm)
    : undefined;

  const terminadas = sessoes.filter((s) => s.fim).sort((a, b) => b.inicio - a.inicio);
  const sugerida = sugestao(rotinas, sessoes);
  const hoje = new Date();
  const semana = inicioDaSemana(hoje);
  const dataTexto = hoje.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });

  const comecar = async (r?: Rotina) => {
    await iniciarSessao(r);
    props.aoAbrirSessao();
  };

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <div className="pilha" style={{ gap: 4 }}>
          <span className="lima" style={{ fontSize: '0.9375rem' }}>{dataTexto.charAt(0).toUpperCase() + dataTexto.slice(1)}</span>
          <h1 className="titulo-ecra">
            {props.ativa ? 'Sessão em curso' : rotinaPrograma ? `Hoje toca ${rotinaPrograma.nome}` : programa && !pos ? 'Programa completo' : sugerida ? `Hoje toca ${sugerida.nome}` : 'Bem-vindo à Forja'}
          </h1>
        </div>

        {props.ativa ? (
          <div className="placa">
            <div className="linha entre">
              <strong>{props.ativa.nome}</strong>
              <span className="lima num">{duracao(props.ativa.inicio)}</span>
            </div>
            <span className="lima">Registo: {resumoRegisto(props.ativa)}</span>
            <button className="botao botao-principal" onClick={props.aoAbrirSessao}>Continuar Sessão</button>
          </div>
        ) : programa && pos ? (
          <div className="placa">
            <button className="item" style={{ minHeight: 0, padding: 0, flexDirection: 'column', alignItems: 'flex-start', gap: 2 }} onClick={() => props.aoAbrirPrograma(programa.id)}>
              <span className="lima pequeno">{programa.nome}</span>
              <strong>Semana {pos.semana + 1} de {programa.semanas.length} · {NOMES_FASE[programa.semanas[pos.semana].fase]}</strong>
              <span className="lima pequeno">
                Dia {pos.dia + 1} de {programa.dias.length}{programa.dias[pos.dia].rotinas.length > 1 ? `, ${pos.turno + 1}.ª Sessão do dia` : ''} · {progressoPrograma(programa, sessoes).feitas} de {progressoPrograma(programa, sessoes).total} Sessões feitas
              </span>
            </button>
            {programa.semanas[pos.semana].fase === 'deload' && <span className="pequeno">Semana de Deload: menos séries e RPE mais baixo, para recuperar.</span>}
            <button className="botao botao-principal" disabled={!rotinaPrograma} onClick={async () => { if (await iniciarSessaoDoPrograma(programa, pos)) props.aoAbrirSessao(); }}>
              Começar Sessão
            </button>
            <div className="linha">
              <button className="botao" style={{ flex: 1 }} onClick={() => db.programas.update(programa.id, { saltados: [...programa.saltados, pos] })}>Saltar</button>
              <button className="botao" style={{ flex: 1 }} onClick={() => comecar()}>Sessão livre</button>
            </div>
            {deload && (
              <div className="aviso pilha">
                <span>
                  Sem progresso nas últimas 3 vezes em {deload.exercicios.slice(0, 3).map(nomeEx).join(', ')}{deload.exercicios.length > 3 ? ` e mais ${deload.exercicios.length - 3}` : ''}. Um Deload ajuda a recuperar e a voltar a progredir.
                </span>
                <button className="botao" onClick={() => db.programas.put(inserirDeload(programa, deload.semana))}>Fazer Deload na próxima semana</button>
              </div>
            )}
          </div>
        ) : programa && !pos ? (
          <div className="placa">
            <span>Fizeste todas as Sessões de {programa.nome}.</span>
            <button className="botao botao-principal" onClick={() => db.programas.update(programa.id, { terminadoEm: Date.now() })}>Marcar como terminado</button>
            {seguinte && <span className="lima pequeno">A seguir na Época {epoca!.nome}: {seguinte.nome}.</span>}
          </div>
        ) : seguinteDoUltimo ? (
          <div className="placa">
            <span>A seguir na Época {epocaUltimo!.nome}: <strong>{seguinteDoUltimo.nome}</strong>.</span>
            <button className="botao botao-principal" onClick={async () => { await comecarPrograma(seguinteDoUltimo); }}>Começar {seguinteDoUltimo.nome}</button>
            <button className="botao botao-texto" onClick={() => comecar()}>Começar Sessão livre</button>
          </div>
        ) : sugerida ? (
          <div className="placa">
            <div className="linha entre lima" style={{ fontSize: '0.9375rem' }}>
              <span>{(() => { const n = sugerida.blocos.reduce((t, b) => t + exerciciosDoBloco(b).length, 0); return n === 1 ? '1 exercício' : `${n} exercícios`; })()}</span>
              <span>A que fizeste há mais tempo</span>
            </div>
            <button className="botao botao-principal" onClick={() => comecar(sugerida)}>Começar Sessão</button>
            <button className="botao botao-texto" onClick={() => comecar()}>Começar Sessão livre</button>
          </div>
        ) : (
          <div className="placa">
            <span>Ainda não tens Rotinas. Cria a primeira ou começa uma Sessão livre e guarda-a como Rotina no fim.</span>
            <button className="botao botao-principal" onClick={() => comecar()}>Começar Sessão livre</button>
            <button className="botao botao-texto" onClick={() => props.aoEditarRotina('nova')}>Criar Rotina</button>
          </div>
        )}

        <section className="pilha">
          <h2 className="subtitulo">Esta semana</h2>
          <div className="semana pequeno lima">
            {DIAS.map((letra, i) => {
              const dia = new Date(semana);
              dia.setDate(semana.getDate() + i);
              const fimDia = dia.getTime() + 86400000;
              const doDia = terminadas.filter((s) => s.inicio >= dia.getTime() && s.inicio < fimDia);
              const cardioDia = cardio.filter((c) => c.data >= dia.getTime() && c.data < fimDia);
              const combateDia = combate.filter((c) => c.data >= dia.getTime() && c.data < fimDia);
              const rpe = (doDia.length ? rpeMedio(doDia[0]) : undefined) ?? [...combateDia, ...cardioDia].find((c) => c.rpe != null)?.rpe;
              const cor = corTempera(rpe);
              const eHoje = dia.toDateString() === hoje.toDateString();
              return (
                <div key={i} className="pilha" style={{ gap: 6, alignItems: 'center' }}>
                  <span style={eHoje ? { color: 'var(--grafite)', fontWeight: 700 } : undefined}>{letra}</span>
                  {doDia.length || cardioDia.length || combateDia.length ? (
                    <span className="dia" style={cor ? { background: cor.fundo, color: cor.texto } : { background: 'var(--aco-linha)' }}>
                      {rpe != null ? fmtRpe(rpe) : '✓'}
                    </span>
                  ) : (
                    <span className={`dia ${eHoje ? 'hoje' : 'vazio'}`} />
                  )}
                </div>
              );
            })}
          </div>
          <span className="lima pequeno">Cada quadrado mostra o RPE médio da Sessão, ou o RPE do combate ou do cardio.</span>
        </section>

        {terminadas.length > 0 && (
          <section className="pilha">
            <h2 className="subtitulo">Últimas Sessões</h2>
            <div className="lista">
              {terminadas.slice(0, 3).map((s) => (
                <button key={s.id} className="item" onClick={() => props.aoVerSessao(s.id)}>
                  <span>{s.nome}</span>
                  <span className="lima pequeno">
                    {new Date(s.inicio).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })}, {resumoRegisto(s)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
