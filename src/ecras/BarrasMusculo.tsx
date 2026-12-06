/** Barras de Séries efetivas por músculo, com a faixa semanal recomendada por trás. */
export function BarrasMusculo(props: { valores: { musculo: string; series: number }[]; gama: { min: number; max: number } }) {
  const { gama } = props;
  const maxBarra = Math.max(gama.max + 4, ...props.valores.map((m) => m.series));
  return (
    <div className="musculos">
      {props.valores.map((m) => (
        <div key={m.musculo} className="musculo">
          <span>{m.musculo}</span>
          <div className="barra-musculo" aria-hidden="true">
            <div className="faixa" style={{ left: `${(gama.min / maxBarra) * 100}%`, width: `${((gama.max - gama.min) / maxBarra) * 100}%` }} />
            <div className="enchimento" style={{ width: `${(m.series / maxBarra) * 100}%` }} />
          </div>
          <span className="num" style={{ textAlign: 'right', fontWeight: 700 }}>{m.series}</span>
        </div>
      ))}
    </div>
  );
}
