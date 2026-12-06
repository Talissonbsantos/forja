import { useState, type ReactElement } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { IconeCardio, IconeCombate, IconeHoje, IconePerfil, IconeProgresso, IconeRotinas } from './Icones';
import { Hoje } from './ecras/Hoje';
import { Planear } from './ecras/Planear';
import { Progresso } from './ecras/Progresso';
import { Perfil } from './ecras/Perfil';
import { Cardio } from './ecras/Cardio';
import { Combate } from './ecras/Combate';
import { EcraSessao } from './ecras/Sessao';
import { EditorRotina } from './ecras/EditorRotina';
import { ResumoSessao } from './ecras/ResumoSessao';

type Separador = 'hoje' | 'programas' | 'cardio' | 'combate' | 'progresso' | 'perfil';

const SEPARADORES: { id: Separador; nome: string; Icone: () => ReactElement }[] = [
  { id: 'hoje', nome: 'Hoje', Icone: IconeHoje },
  { id: 'programas', nome: 'Programas', Icone: IconeRotinas },
  { id: 'cardio', nome: 'Cardio', Icone: IconeCardio },
  { id: 'combate', nome: 'Combate', Icone: IconeCombate },
  { id: 'progresso', nome: 'Progresso', Icone: IconeProgresso },
  { id: 'perfil', nome: 'Perfil', Icone: IconePerfil },
];

export function App() {
  const [separador, setSeparador] = useState<Separador>('hoje');
  const [sessaoMinimizada, setSessaoMinimizada] = useState(false);
  const [rotinaEmEdicao, setRotinaEmEdicao] = useState<string | null>(null);
  const [resumo, setResumo] = useState<string | null>(null);
  const [programaAberto, setProgramaAberto] = useState<string | null>(null);

  const ativa = useLiveQuery(async () => (await db.sessoes.toArray()).find((s) => !s.fim) ?? null);

  const abrirSessao = () => setSessaoMinimizada(false);

  if (ativa && !sessaoMinimizada) {
    return (
      <EcraSessao
        sessao={ativa}
        aoMinimizar={() => setSessaoMinimizada(true)}
        aoTerminar={(id) => {
          setResumo(id);
          setSeparador('hoje');
        }}
      />
    );
  }

  if (resumo) return <ResumoSessao sessaoId={resumo} aoFechar={() => setResumo(null)} />;
  if (rotinaEmEdicao) return <EditorRotina rotinaId={rotinaEmEdicao} aoFechar={() => setRotinaEmEdicao(null)} />;

  return (
    <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      <main style={{ flex: 1 }}>
        {separador === 'hoje' && (
          <Hoje
            ativa={ativa ?? null}
            aoAbrirSessao={abrirSessao}
            aoEditarRotina={setRotinaEmEdicao}
            aoVerSessao={setResumo}
            aoAbrirPrograma={(id) => { setProgramaAberto(id); setSeparador('programas'); }}
          />
        )}
        {separador === 'programas' && (
          <Planear aoEditarRotina={setRotinaEmEdicao} aoAbrirSessao={abrirSessao} abrirPrograma={programaAberto} aoAbrirPrograma={setProgramaAberto} />
        )}
        {separador === 'cardio' && <Cardio />}
        {separador === 'combate' && <Combate />}
        {separador === 'progresso' && <Progresso aoVerSessao={setResumo} />}
        {separador === 'perfil' && <Perfil />}
      </main>
      <nav className="barra-nav" aria-label="Navegação principal">
        {SEPARADORES.map(({ id, nome, Icone }) => (
          <button key={id} aria-current={separador === id ? 'page' : undefined} onClick={() => { if (id === 'programas' && separador === 'programas') setProgramaAberto(null); setSeparador(id); }}>
            <Icone />
            {nome}
          </button>
        ))}
      </nav>
    </div>
  );
}
