import { VERSAO } from '../atualizar';
import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFINICOES_PADRAO, type Definicoes } from '../db';
import { cardioEmCsv, combateEmCsv, criarCopia, descarregar, restaurarCopia, seriesEmCsv, validarCopia, type Copia } from '../backup';
import { fmtKg } from '../logica';
import { EQUIPAMENTOS } from '../biblioteca';
import { gamaDe } from '../progresso';

const PERFIL_PADRAO = { diasPorSemana: 4, minutosPorSessao: 60, equipamento: [] as string[] };

const CHAVE_ULTIMA = 'forja:ultima-copia';
const lerUltima = () => {
  try {
    return localStorage.getItem(CHAVE_ULTIMA);
  } catch {
    return null;
  }
};

export function Perfil() {
  const def = useLiveQuery(() => db.definicoes.get('definicoes')) ?? DEFINICOES_PADRAO;
  const [ultima, setUltima] = useState(lerUltima);
  const [aRestaurar, setARestaurar] = useState<Copia | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const ficheiro = useRef<HTMLInputElement>(null);

  const mudar = (p: Partial<Definicoes>) => db.definicoes.put({ ...def, ...p });
  const perfil = def.perfil ?? PERFIL_PADRAO;
  const gama = gamaDe(def);
  const hoje = new Date().toISOString().slice(0, 10);

  const exportar = async (formato: 'json' | 'csv' | 'cardio' | 'combate') => {
    const c = await criarCopia();
    if (formato === 'json') descarregar(`forja-copia-${hoje}.json`, JSON.stringify(c), 'application/json');
    else if (formato === 'csv') descarregar(`forja-series-${hoje}.csv`, seriesEmCsv(c), 'text/csv');
    else if (formato === 'cardio') descarregar(`forja-cardio-${hoje}.csv`, cardioEmCsv(c), 'text/csv');
    else descarregar(`forja-combate-${hoje}.csv`, combateEmCsv(c), 'text/csv');
    const agora = new Date().toLocaleString('pt-PT');
    try {
      localStorage.setItem(CHAVE_ULTIMA, agora);
    } catch { /* sem armazenamento local */ }
    setUltima(agora);
  };

  const escolherFicheiro = async (f: File | undefined) => {
    setMensagem(null);
    if (!f) return;
    try {
      setARestaurar(validarCopia(JSON.parse(await f.text())));
    } catch (e) {
      setMensagem(e instanceof SyntaxError ? 'O ficheiro não é um JSON válido. Escolhe o ficheiro forja-copia-….json.' : (e as Error).message);
    }
    if (ficheiro.current) ficheiro.current.value = '';
  };

  return (
    <div className="ecra">
      <div className="ecra-corpo">
        <h1 className="titulo-ecra">Perfil</h1>

        <section className="placa">
          <h2 className="subtitulo">Cópia de segurança</h2>
          <span className="lima pequeno">
            Os teus dados só existem neste iPhone. Exporta uma cópia de vez em quando e guarda-a no iCloud Drive (em Ficheiros).
            {ultima ? ` Última cópia: ${ultima}.` : ' Ainda não exportaste nenhuma cópia.'}
          </span>
          <button className="botao botao-principal" onClick={() => exportar('json')}>Exportar cópia de segurança</button>
          <button className="botao" onClick={() => exportar('csv')}>Exportar Séries em CSV</button>
          <button className="botao" onClick={() => exportar('cardio')}>Exportar cardio em CSV</button>
          <button className="botao" onClick={() => exportar('combate')}>Exportar combate em CSV</button>
          <button className="botao" onClick={() => ficheiro.current?.click()}>Importar cópia de segurança</button>
          <input ref={ficheiro} type="file" accept="application/json,.json" hidden onChange={(e) => escolherFicheiro(e.target.files?.[0])} />
          {mensagem && <div className="aviso">{mensagem}</div>}
          {aRestaurar && (
            <div className="aviso pilha">
              <span>
                Substituir todos os dados atuais pela cópia de {new Date(aRestaurar.exportadaEm).toLocaleString('pt-PT')}? Tem {aRestaurar.sessoes.length} Sessões, {aRestaurar.rotinas.length} Rotinas, {aRestaurar.cardio.length} atividades de cardio e {aRestaurar.combate.length} sessões de combate e {aRestaurar.programas.length} Programas.
              </span>
              <div className="linha">
                <button className="botao" style={{ flex: 1 }} onClick={() => setARestaurar(null)}>Cancelar</button>
                <button
                  className="botao botao-perigo"
                  style={{ flex: 1 }}
                  onClick={async () => {
                    await restaurarCopia(aRestaurar);
                    setARestaurar(null);
                    setMensagem('Cópia importada.');
                  }}
                >
                  Substituir dados
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="placa">
          <h2 className="subtitulo">Atleta</h2>
          <span className="lima pequeno">Serve para montar os Programas: dias de treino, tempo de cada Sessão e o equipamento que tens.</span>
          <div className="grelha-campos">
            <label className="campo">Dias por semana
              <select value={perfil.diasPorSemana} onChange={(e) => mudar({ perfil: { ...perfil, diasPorSemana: Number(e.target.value) } })}>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="campo">Minutos por Sessão
              <select value={perfil.minutosPorSessao} onChange={(e) => mudar({ perfil: { ...perfil, minutosPorSessao: Number(e.target.value) } })}>
                {[30, 45, 60, 75, 90, 120].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>
          <label className="linha entre" style={{ minHeight: 'var(--toque)' }}>
            <span>Ginásio completo</span>
            <input type="checkbox" checked={!perfil.equipamento.length} style={{ width: 28, height: 28 }}
              onChange={(e) => mudar({ perfil: { ...perfil, equipamento: e.target.checked ? [] : EQUIPAMENTOS.filter((x) => x !== 'Nenhum') } })} />
          </label>
          {perfil.equipamento.length > 0 && (
            <div className="fichas">
              {EQUIPAMENTOS.filter((x) => x !== 'Nenhum' && x !== 'Peso corporal').map((eq) => {
                const tem = perfil.equipamento.includes(eq);
                return (
                  <button key={eq} className="ficha" aria-pressed={tem} style={tem ? { background: 'var(--grafite)', color: 'var(--aco)', border: 'none' } : { border: 'none' }}
                    onClick={() => {
                      const lista = tem ? perfil.equipamento.filter((x) => x !== eq) : [...perfil.equipamento, eq];
                      mudar({ perfil: { ...perfil, equipamento: lista.length ? lista : ['Peso corporal'] } });
                    }}>
                    {eq}
                  </button>
                );
              })}
            </div>
          )}
          <span className="lima pequeno">Faixa de Séries efetivas por músculo por semana (Helms: cerca de 10 a 20 para hipertrofia).</span>
          <div className="grelha-campos">
            <label className="campo">Mínimo
              <input inputMode="numeric" defaultValue={gama.min} onBlur={(e) => { const n = Number(e.target.value); if (n > 0 && n < gama.max) mudar({ gamaSemanal: { ...gama, min: n } }); }} />
            </label>
            <label className="campo">Máximo
              <input inputMode="numeric" defaultValue={gama.max} onBlur={(e) => { const n = Number(e.target.value); if (n > gama.min) mudar({ gamaSemanal: { ...gama, max: n } }); }} />
            </label>
          </div>
        </section>

        <section className="placa">
          <h2 className="subtitulo">Temporizador de descanso</h2>
          <label className="linha entre" style={{ minHeight: 'var(--toque)' }}>
            <span>Contar o descanso depois de cada Série</span>
            <input type="checkbox" checked={def.temporizador} onChange={(e) => mudar({ temporizador: e.target.checked })} style={{ width: 28, height: 28 }} />
          </label>
          <label className="campo">Descanso padrão em Sessões livres (segundos)
            <input inputMode="numeric" value={def.descansoPadraoSeg} onChange={(e) => mudar({ descansoPadraoSeg: Number(e.target.value) || 0 })} />
          </label>
          <span className="lima pequeno">O som só toca com a app aberta. O ecrã fica ligado durante a Sessão.</span>
        </section>

        <section className="placa">
          <h2 className="subtitulo">Salto mínimo de carga</h2>
          <span className="lima pequeno">Quanto sobem e descem os botões − e + em cada equipamento.</span>
          {Object.entries(def.saltos).map(([eq, v]) => (
            <label key={eq} className="linha entre">
              <span>{eq}</span>
              <span className="linha" style={{ gap: 6 }}>
                <input
                  className="num"
                  inputMode="decimal"
                  aria-label={`Salto em kg para ${eq}`}
                  defaultValue={fmtKg(v)}
                  onBlur={(e) => {
                    const n = Number(e.target.value.replace(',', '.'));
                    if (n > 0) mudar({ saltos: { ...def.saltos, [eq]: n } });
                  }}
                  style={{ width: '5em', minHeight: 44, borderRadius: 12, border: '2px solid var(--aco-linha)', background: 'var(--aco)', textAlign: 'center' }}
                />
                <span className="lima">kg</span>
              </span>
            </label>
          ))}
        </section>

        <section className="placa">
          <h2 className="subtitulo">Instalar no iPhone</h2>
          <span className="pequeno">No Safari, toca em Partilhar e depois em "Adicionar ao ecrã principal". Depois de instalada, a Forja funciona sem internet.</span>
          <span className="lima pequeno">Versão {VERSAO}. Com rede, a Forja procura versões novas quando a abres e atualiza-se sozinha.</span>
        </section>
      </div>
    </div>
  );
}
