import { useEffect, useRef, useState } from 'react';
import { fmtKg } from '../logica';

export interface Ponto {
  data: number;
  valor: number;
}

const fmtData = (t: number, longo = false) =>
  new Date(t).toLocaleDateString('pt-PT', longo ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });

function useLargura<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [largura, setLargura] = useState(320);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setLargura(Math.max(200, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, largura] as const;
}

/** Escala com 3 a 4 marcas "redondas". */
function marcas(min: number, max: number) {
  if (min === max) { min -= 1; max += 1; }
  const bruto = (max - min) / 3;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((p) => p >= bruto) ?? 10 * pot;
  const ini = Math.floor(min / passo) * passo;
  const fim = Math.ceil(max / passo) * passo;
  const r: number[] = [];
  for (let v = ini; v <= fim + passo / 2; v += passo) r.push(Math.round(v * 100) / 100);
  return r;
}

const fmtEixo = (v: number) => (v >= 10000 ? `${fmtKg(Math.round(v / 100) / 10)} t` : fmtKg(v));

/**
 * Gráfico de uma série ao longo do tempo: linha de 2 px (ou barras), marcadores, grelha discreta e leitura ao tocar.
 * Uma só série, por isso sem legenda: o título da secção dá-lhe o nome.
 */
export function Grafico(props: {
  pontos: Ponto[];
  forma?: 'linha' | 'barras';
  formatar?: (v: number) => string;
  /** Rótulos do eixo vertical; por omissão, números em kg/t. */
  formatarEixo?: (v: number) => string;
  /** Texto da data do ponto; por omissão, o dia. */
  formatarData?: (t: number) => string;
  descricao: string;
}) {
  const { pontos, forma = 'linha' } = props;
  const formatar = props.formatar ?? ((v: number) => `${fmtKg(Math.round(v * 2) / 2)} kg`);
  const eixo = props.formatarEixo ?? fmtEixo;
  const dataLonga = props.formatarData ?? ((t: number) => fmtData(t, true));
  const [ref, largura] = useLargura<HTMLDivElement>();
  const [ativo, setAtivo] = useState<number | null>(null);
  const altura = 180;
  const m = { cima: 12, baixo: 24, esq: 44, dir: 12 };

  if (pontos.length === 0) return <p className="lima pequeno">Ainda sem dados.</p>;

  const valores = pontos.map((p) => p.valor);
  const ys = marcas(forma === 'barras' ? 0 : Math.min(...valores), Math.max(...valores));
  const yMin = ys[0];
  const yMax = ys[ys.length - 1];
  const w = largura - m.esq - m.dir;
  const h = altura - m.cima - m.baixo;
  const n = pontos.length;
  const passoX = forma === 'barras' ? w / n : n > 1 ? w / (n - 1) : 0;
  const x = (i: number) => m.esq + (forma === 'barras' ? passoX * (i + 0.5) : n > 1 ? passoX * i : w / 2);
  const y = (v: number) => m.cima + h - ((v - yMin) / (yMax - yMin || 1)) * h;
  const sel = ativo != null && ativo < n ? ativo : n - 1;
  const p = pontos[sel];

  const tocar = (clientX: number, alvo: SVGSVGElement) => {
    const r = alvo.getBoundingClientRect();
    const px = clientX - r.left;
    let melhor = 0;
    for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(melhor) - px)) melhor = i;
    setAtivo(melhor);
  };

  // Rótulos de data: primeira, última e, se couber, a do meio.
  const datas = n === 1 ? [0] : n < 5 ? pontos.map((_, i) => i) : [0, Math.floor((n - 1) / 2), n - 1];
  const largBarra = Math.max(2, Math.min(28, passoX - 2));

  return (
    <div className="grafico" ref={ref}>
      <div className="linha entre" aria-live="polite">
        <span className="num" style={{ fontSize: '1.5rem', fontWeight: 800 }}>{formatar(p.valor)}</span>
        <span className="lima pequeno">{dataLonga(p.data)}</span>
      </div>
      <svg
        width={largura}
        height={altura}
        role="img"
        aria-label={props.descricao}
        style={{ touchAction: 'pan-y', display: 'block' }}
        onPointerDown={(e) => tocar(e.clientX, e.currentTarget)}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && tocar(e.clientX, e.currentTarget)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setAtivo(null)}
      >
        {ys.map((v) => (
          <g key={v}>
            <line x1={m.esq} x2={largura - m.dir} y1={y(v)} y2={y(v)} stroke="var(--aco-linha)" strokeWidth={1} />
            <text x={m.esq - 6} y={y(v)} dy="0.32em" textAnchor="end" className="eixo">{eixo(v)}</text>
          </g>
        ))}
        {datas.map((i) => (
          <text key={i} x={x(i)} y={altura - 6} textAnchor={n > 1 && i === 0 ? 'start' : n > 1 && i === n - 1 ? 'end' : 'middle'} className="eixo">
            {fmtData(pontos[i].data)}
          </text>
        ))}
        <line x1={x(sel)} x2={x(sel)} y1={m.cima} y2={m.cima + h} stroke="var(--lima)" strokeWidth={1} strokeDasharray="3 3" />
        {forma === 'barras' ? (
          pontos.map((pt, i) => {
            const topo = y(pt.valor);
            const alt = Math.max(0, m.cima + h - topo);
            const raio = Math.min(4, alt, largBarra / 2);
            const x0 = x(i) - largBarra / 2;
            const fundo = m.cima + h;
            const d = `M${x0},${fundo} V${topo + raio} Q${x0},${topo} ${x0 + raio},${topo} H${x0 + largBarra - raio} Q${x0 + largBarra},${topo} ${x0 + largBarra},${topo + raio} V${fundo} Z`;
            return <path key={i} d={d} fill="var(--acao)" opacity={i === sel ? 1 : 0.55} />;
          })
        ) : (
          <>
            <polyline
              points={pontos.map((pt, i) => `${x(i)},${y(pt.valor)}`).join(' ')}
              fill="none" stroke="var(--acao)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
            />
            {pontos.map((pt, i) => (
              <circle key={i} cx={x(i)} cy={y(pt.valor)} r={i === sel ? 6 : 4} fill="var(--acao)" stroke="var(--aco-polido)" strokeWidth={2} />
            ))}
          </>
        )}
      </svg>
      <details className="valores">
        <summary className="lima pequeno">Ver valores</summary>
        <table>
          <tbody>
            {[...pontos].reverse().map((pt, i) => (
              <tr key={i}><td className="lima">{dataLonga(pt.data)}</td><td className="num">{formatar(pt.valor)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
