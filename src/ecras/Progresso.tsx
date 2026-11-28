import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { contarSeries, duracao, fmtKg, volumeSessao } from '../logica';

/** No passo 1 o Progresso é o histórico de Sessões; os gráficos e recordes chegam no passo 2. */
export function Progresso(props: { aoVerSessao: (id: string) => void }) {
  const sessoes = useLiveQuery(() => db.sessoes.orderBy('inicio').reverse().toArray());
  if (!sessoes) return null;
  const terminadas = sessoes.filter((s) => s.fim);

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <h1 className="titulo-ecra">Progresso</h1>
        <div className="aviso lima">Os gráficos, recordes e o volume semanal por músculo chegam na próxima versão. Por agora, aqui fica o histórico.</div>
        <h2 className="subtitulo">Histórico</h2>
        {terminadas.length === 0 && <p className="lima">Ainda não terminaste nenhuma Sessão.</p>}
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
                {contarSeries(s)} Séries<br />{fmtKg(Math.round(volumeSessao(s)))} kg
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
