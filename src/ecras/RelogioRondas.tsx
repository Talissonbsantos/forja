import { useEffect, useRef } from 'react';
import type { EstadoRelogio } from '../circuitos';
import { fmtTempo } from '../circuitos';
import { AVISO_SEG, sinalCombate, type ConfigRondas } from '../combate';
import { bip } from '../som';

/** Toca os bips do temporizador de rondas: contagem, início e fim de cada ronda, aviso a 10 s do fim. */
export function useSinaisRondas(estado: EstadoRelogio, rondaSeg: number, pausado: boolean) {
  const antes = useRef<EstadoRelogio>(estado);
  useEffect(() => {
    const s = sinalCombate(antes.current, estado, rondaSeg);
    if (s && !pausado) bip(s);
    antes.current = estado;
  });
}

/** Mostrador grande do temporizador de rondas. */
export function RelogioRondas(props: { estado: EstadoRelogio; cfg: ConfigRondas; pausado: boolean }) {
  const { estado, cfg, pausado } = props;
  const descanso = estado.fase === 'descanso';
  const aviso = estado.fase === 'trabalho' && estado.mostrador <= AVISO_SEG && cfg.rondaSeg > 2 * AVISO_SEG;
  const fase = pausado ? 'Em pausa' : estado.fase === 'preparar' ? 'Prepara' : descanso ? 'Descanso' : estado.fase === 'fim' ? 'Fim' : 'Ronda';
  const linha =
    estado.fase === 'preparar' ? `${cfg.rondas} rondas de ${fmtTempo(cfg.rondaSeg)}` :
    descanso ? `A seguir: ronda ${estado.ronda + 1} de ${cfg.rondas}` :
    estado.fase === 'fim' ? `${cfg.rondas} rondas feitas` :
    `Ronda ${estado.ronda} de ${cfg.rondas}`;
  return (
    <>
      <div className={`relogio ${descanso ? 'descanso-fase' : ''} ${aviso ? 'aviso-fim' : ''}`} role="timer" aria-live="off">
        <span className="fase">{fase}</span>
        <span className="mostrador">{fmtTempo(estado.mostrador)}</span>
        <span className="lima" style={{ fontWeight: 600, fontSize: '1.25rem' }}>{linha}</span>
      </div>
      {estado.fase !== 'preparar' && estado.fase !== 'parado' && (
        <div className="progresso-descanso"><div style={{ width: `${Math.min(100, estado.progresso * 100)}%` }} /></div>
      )}
      <div className="pontos-rondas" aria-hidden="true">
        {Array.from({ length: cfg.rondas }, (_, i) => {
          const feita = i + 1 < estado.ronda || (i + 1 === estado.ronda && (descanso || estado.fase === 'fim'));
          const atual = i + 1 === estado.ronda && estado.fase === 'trabalho';
          return <span key={i} className={feita ? 'feita' : atual ? 'atual' : ''} />;
        })}
      </div>
    </>
  );
}
