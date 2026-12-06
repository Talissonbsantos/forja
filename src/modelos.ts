import type { Bloco, BlocoCombate, BlocoCronometrado, Divisao, Exercicio, ModalidadeCombate, NivelTreino, Objetivo, PerfilAtleta, Programa, Rotina, SerieAlvo } from './db';
import { novoId } from './db';
import { slug } from './biblioteca';
import { NOMES_OBJETIVO, semanasModelo } from './periodizacao';

// Programas-modelo: divisões curadas (exercícios escolhidos por papel) e prescrição por Objetivo,
// segundo "The Muscle and Strength Pyramid". O equipamento do Perfil escolhe a alternativa de cada exercício.

/** Papel do exercício na Rotina: X explosivo, P principal, S secundário, A acessório, I isolamento. */
type Papel = 'X' | 'P' | 'S' | 'A' | 'I';
type Vaga = [Papel, string[]];

interface Prescricao {
  series: number;
  repsMin: number;
  repsMax: number;
  rpe?: number;
  descanso: number;
}

/** Séries, reps, RPE alvo e descanso por Objetivo e papel. */
const PRESCRICAO: Record<Objetivo, Record<Papel, Prescricao>> = {
  hipertrofia: {
    X: { series: 3, repsMin: 3, repsMax: 5, rpe: 7, descanso: 120 },
    P: { series: 3, repsMin: 6, repsMax: 10, rpe: 8, descanso: 150 },
    S: { series: 3, repsMin: 8, repsMax: 12, rpe: 8, descanso: 120 },
    A: { series: 3, repsMin: 10, repsMax: 15, rpe: 8.5, descanso: 90 },
    I: { series: 3, repsMin: 12, repsMax: 20, rpe: 9, descanso: 60 },
  },
  forca: {
    X: { series: 3, repsMin: 2, repsMax: 3, rpe: 7, descanso: 150 },
    P: { series: 4, repsMin: 3, repsMax: 5, rpe: 8, descanso: 210 },
    S: { series: 3, repsMin: 5, repsMax: 8, rpe: 8, descanso: 150 },
    A: { series: 3, repsMin: 8, repsMax: 12, rpe: 8, descanso: 90 },
    I: { series: 2, repsMin: 10, repsMax: 15, rpe: 8.5, descanso: 60 },
  },
  potencia: {
    X: { series: 4, repsMin: 2, repsMax: 3, rpe: 7, descanso: 180 },
    P: { series: 4, repsMin: 3, repsMax: 5, rpe: 7.5, descanso: 180 },
    S: { series: 3, repsMin: 4, repsMax: 6, rpe: 8, descanso: 150 },
    A: { series: 3, repsMin: 6, repsMax: 10, rpe: 8, descanso: 90 },
    I: { series: 2, repsMin: 10, repsMax: 15, rpe: 8, descanso: 60 },
  },
  powerbuilding: {
    X: { series: 3, repsMin: 2, repsMax: 3, rpe: 7, descanso: 150 },
    P: { series: 4, repsMin: 3, repsMax: 5, rpe: 8, descanso: 210 },
    S: { series: 3, repsMin: 6, repsMax: 10, rpe: 8, descanso: 120 },
    A: { series: 3, repsMin: 8, repsMax: 12, rpe: 8.5, descanso: 90 },
    I: { series: 3, repsMin: 12, repsMax: 20, rpe: 9, descanso: 60 },
  },
  hyrox: {
    X: { series: 3, repsMin: 3, repsMax: 5, rpe: 7, descanso: 120 },
    P: { series: 3, repsMin: 4, repsMax: 6, rpe: 8, descanso: 180 },
    S: { series: 3, repsMin: 6, repsMax: 10, rpe: 8, descanso: 120 },
    A: { series: 3, repsMin: 10, repsMax: 15, rpe: 8, descanso: 90 },
    I: { series: 2, repsMin: 12, repsMax: 20, rpe: 8.5, descanso: 60 },
  },
};

// Alternativas por ordem de preferência; fica a primeira cujo equipamento existe.
const AGACH = ['Agachamento com barra', 'Agachamento na Smith', 'Agachamento hack', 'Leg press', 'Agachamento goblet', 'Agachamento búlgaro'];
const AGACH2 = ['Agachamento frontal', 'Agachamento búlgaro', 'Leg press', 'Agachamento goblet'];
const PERNAS = ['Leg press', 'Agachamento búlgaro', 'Afundos com halteres', 'Afundos a andar'];
const PM = ['Peso morto', 'Peso morto com trap bar', 'Peso morto romeno com halteres', 'Swing com kettlebell'];
const RDL = ['Peso morto romeno', 'Peso morto romeno com halteres', 'Peso morto romeno unilateral', 'Hiperextensões'];
const SUP = ['Supino com barra', 'Supino com halteres', 'Supino na Smith', 'Supino na máquina', 'Flexões com lastro', 'Flexões'];
const SUP2 = ['Supino com halteres', 'Supino na máquina', 'Supino com barra', 'Flexões'];
const SUPINC = ['Supino inclinado com halteres', 'Supino inclinado com barra', 'Supino inclinado na Smith', 'Flexões declinadas'];
const OMB = ['Press militar com barra', 'Press de ombros com halteres', 'Press de ombros na máquina', 'Pino com flexões'];
const OMB2 = ['Press de ombros com halteres', 'Press de ombros na máquina', 'Landmine press', 'Pino com flexões'];
const REMADA = ['Remada curvada com barra', 'Remada com halter unilateral', 'Remada na máquina', 'Remada sentada na polia', 'Remada invertida'];
const REMADA2 = ['Remada sentada na polia', 'Remada com halter unilateral', 'Remada na máquina', 'Remada invertida'];
const VERT = ['Elevações', 'Puxada à frente', 'Elevações com pega neutra', 'Remada invertida'];
const VERT2 = ['Puxada à frente', 'Puxada com pega neutra', 'Elevações em supinação', 'Elevações'];
const LAT = ['Elevações laterais', 'Elevações laterais na polia', 'Elevações laterais na máquina'];
const POST = ['Face pull', 'Aberturas invertidas com halteres', 'Peck deck invertido'];
const BIC = ['Curl com halteres', 'Curl com barra EZ', 'Curl na polia', 'Curl martelo'];
const BIC2 = ['Curl inclinado com halteres', 'Curl Bayesian na polia', 'Curl martelo'];
const TRI = ['Tríceps na polia com corda', 'Testa com halteres', 'Fundos no banco'];
const TRI2 = ['Extensão de tríceps acima da cabeça na polia', 'Extensão de tríceps acima da cabeça com halter', 'Fundos no banco'];
const FUNDOS = ['Fundos nas paralelas', 'Supino com pega fechada', 'Fundos na máquina'];
const FEM = ['Curl femoral sentado', 'Curl femoral deitado', 'Curl nórdico'];
const GEM = ['Gémeos em pé na máquina', 'Gémeos unilateral com halter', 'Gémeos no leg press'];
const QUAD = ['Extensão de pernas', 'Sissy squat'];
const GLU = ['Hip thrust com barra', 'Hip thrust na máquina', 'Ponte de glúteos'];
const PEITO = ['Peck deck', 'Cruzamento na polia', 'Aberturas com halteres', 'Flexões'];
const ABS = ['Abdominal na polia', 'Elevação de joelhos suspenso', 'Roda abdominal', 'Crunch'];
const TRAP = ['Encolhimentos com halteres', 'Encolhimentos com barra'];
const PULLOVER = ['Pullover na polia', 'Pullover com halter'];
/** Explosivos para o Objetivo Potência (um por dia, a rodar). */
const EXPLOSIVOS = [
  ['Power clean', 'Salto à caixa', 'Swing com kettlebell'],
  ['Push press', 'Lançamento de bola medicinal', 'Salto com agachamento'],
  ['Hang clean', 'Salto com agachamento', 'Swing com kettlebell'],
  ['Salto à caixa', 'Salto com agachamento'],
  ['Slam com bola medicinal', 'Salto com agachamento'],
];

interface RotinaModelo {
  nome: string;
  vagas: Vaga[];
}

interface DivisaoModelo {
  nome: string;
  descricao: string;
  /** Dias por semana recomendados. */
  dias: number[];
  rotinas: RotinaModelo[];
}

export const DIVISOES: Record<Exclude<Divisao, 'personalizada'>, DivisaoModelo> = {
  'corpo-inteiro': {
    nome: 'Corpo inteiro',
    descricao: 'Todos os músculos em cada Sessão (A, B, C). Boa com 2 a 3 dias por semana e para quem começa.',
    dias: [2, 3],
    rotinas: [
      { nome: 'Corpo inteiro A', vagas: [['P', AGACH], ['P', SUP], ['S', REMADA], ['S', RDL], ['I', LAT], ['I', BIC]] },
      { nome: 'Corpo inteiro B', vagas: [['P', PM], ['P', OMB], ['S', VERT], ['S', AGACH2], ['A', SUPINC], ['I', TRI]] },
      { nome: 'Corpo inteiro C', vagas: [['S', AGACH2], ['S', SUP2], ['S', REMADA2], ['A', GLU], ['I', FEM], ['I', POST], ['I', GEM]] },
    ],
  },
  'superior-inferior': {
    nome: 'Superior / Inferior',
    descricao: 'Alterna parte de cima e parte de baixo. Cada músculo 2 vezes por semana com 4 dias.',
    dias: [4],
    rotinas: [
      { nome: 'Superior A', vagas: [['P', SUP], ['P', REMADA], ['S', OMB2], ['S', VERT2], ['I', LAT], ['I', BIC], ['I', TRI]] },
      { nome: 'Inferior A', vagas: [['P', AGACH], ['S', RDL], ['A', PERNAS], ['I', FEM], ['I', GEM], ['A', ABS]] },
      { nome: 'Superior B', vagas: [['P', OMB], ['P', VERT], ['S', SUPINC], ['S', REMADA2], ['I', PEITO], ['I', BIC2], ['I', TRI2]] },
      { nome: 'Inferior B', vagas: [['P', PM], ['S', AGACH2], ['A', GLU], ['I', QUAD], ['I', FEM], ['I', GEM]] },
    ],
  },
  ppl: {
    nome: 'Push / Pull / Legs',
    descricao: 'Empurrar, puxar e pernas. Com 6 dias cada músculo treina 2 vezes por semana; com 3 dias, só 1.',
    dias: [3, 5, 6],
    rotinas: [
      { nome: 'Push A', vagas: [['P', SUP], ['S', SUPINC], ['S', OMB2], ['I', LAT], ['I', TRI]] },
      { nome: 'Pull A', vagas: [['P', VERT], ['S', REMADA], ['A', REMADA2], ['I', POST], ['I', BIC]] },
      { nome: 'Legs A', vagas: [['P', AGACH], ['S', RDL], ['A', PERNAS], ['I', FEM], ['I', GEM]] },
      { nome: 'Push B', vagas: [['P', OMB], ['S', SUP2], ['A', FUNDOS], ['I', LAT], ['I', TRI2]] },
      { nome: 'Pull B', vagas: [['P', REMADA], ['S', VERT2], ['I', POST], ['I', BIC2], ['A', TRAP]] },
      { nome: 'Legs B', vagas: [['P', PM], ['S', AGACH2], ['A', GLU], ['I', QUAD], ['I', GEM], ['A', ABS]] },
    ],
  },
  'por-musculo': {
    nome: 'Por grupo muscular',
    descricao: 'Um grupo por dia (peito, costas, pernas, ombros, braços). Cada músculo só 1 vez por semana: Helms recomenda pelo menos 2.',
    dias: [5],
    rotinas: [
      { nome: 'Peito', vagas: [['P', SUP], ['S', SUPINC], ['A', FUNDOS], ['I', PEITO]] },
      { nome: 'Costas', vagas: [['P', VERT], ['P', REMADA], ['S', REMADA2], ['A', VERT2], ['I', PULLOVER]] },
      { nome: 'Pernas', vagas: [['P', AGACH], ['S', RDL], ['A', PERNAS], ['I', QUAD], ['I', FEM], ['I', GEM]] },
      { nome: 'Ombros', vagas: [['P', OMB], ['I', LAT], ['I', POST], ['A', TRAP], ['A', ABS]] },
      { nome: 'Braços', vagas: [['S', FUNDOS], ['I', BIC], ['I', TRI], ['I', BIC2], ['I', TRI2]] },
    ],
  },
};

export const NOMES_DIVISAO_PROGRAMA: Record<Divisao, string> = {
  'corpo-inteiro': 'Corpo inteiro',
  'superior-inferior': 'Superior / Inferior',
  ppl: 'Push / Pull / Legs',
  'por-musculo': 'Por grupo muscular',
  personalizada: 'Personalizada',
};

/** Divisão recomendada para um número de dias por semana. */
export function divisaoRecomendada(dias: number): Exclude<Divisao, 'personalizada'> {
  if (dias <= 3) return 'corpo-inteiro';
  if (dias === 4 || dias === 5) return 'superior-inferior';
  return 'ppl';
}

const SEMPRE = new Set(['Peso corporal', 'Nenhum']);

/** Escolhe a primeira alternativa possível com o equipamento do Perfil (vazio = ginásio completo). */
export function escolherExercicio(alternativas: string[], equipamento: string[], biblioteca: Exercicio[]): Exercicio | undefined {
  const porNome = new Map(biblioteca.map((e) => [e.id, e]));
  const existentes = alternativas.map((n) => porNome.get(slug(n))).filter((e): e is Exercicio => !!e);
  if (!equipamento.length) return existentes[0];
  return existentes.find((e) => SEMPRE.has(e.equipamento) || equipamento.includes(e.equipamento)) ?? existentes.find((e) => SEMPRE.has(e.equipamento));
}

function seriesAlvo(p: Prescricao): SerieAlvo[] {
  return Array.from({ length: p.series }, () => {
    const s: SerieAlvo = { tipo: 'normal', repsMin: p.repsMin, repsMax: p.repsMax };
    if (p.rpe != null) s.rpeAlvo = p.rpe;
    return s;
  });
}

/** Rotina a partir de um modelo, com a prescrição do Objetivo. Cada exercício fica no seu Bloco de Séries. */
function rotinaDoModelo(m: RotinaModelo, objetivo: Objetivo, equipamento: string[], biblioteca: Exercicio[], indice: number, sufixo: string): Rotina {
  const vagas: Vaga[] = objetivo === 'potencia' ? [['X', EXPLOSIVOS[indice % EXPLOSIVOS.length]], ...m.vagas.slice(0, -1)] : m.vagas;
  const usados = new Set<string>();
  const blocos: Bloco[] = [];
  for (const [papel, alternativas] of vagas) {
    const e = escolherExercicio(alternativas.filter((n) => !usados.has(slug(n))), equipamento, biblioteca);
    if (!e) continue;
    usados.add(e.id);
    const p = PRESCRICAO[objetivo][papel];
    blocos.push({ id: novoId(), formato: 'series', parte: 'principal', exercicios: [{ exercicioId: e.id, series: seriesAlvo(p), descansoSeg: p.descanso }] });
  }
  return { id: novoId(), nome: `${m.nome}${sufixo}`, criadaEm: Date.now() + indice, blocos };
}

/** Rotinas de condicionamento Hyrox (2.ª Sessão dos dias de força). */
export function rotinasHyrox(): Rotina[] {
  const intervalos: BlocoCronometrado = {
    id: novoId(), formato: 'intervalos', parte: 'principal', nome: 'Corrida intervalada',
    itens: [{ exercicioId: 'corrida', quantidade: 180, unidade: 's' }],
    rondas: 6, trabalhoSeg: 180, descansoSeg: 90, series: 1, descansoSeriesSeg: 0,
  };
  const circuito: BlocoCronometrado = {
    id: novoId(), formato: 'circuito', parte: 'principal', nome: 'Circuito Hyrox',
    itens: [
      { exercicioId: 'corrida', quantidade: 1000, unidade: 'm' },
      { exercicioId: 'sled-push', quantidade: 50, unidade: 'm' },
      { exercicioId: 'remo-no-ergometro', quantidade: 500, unidade: 'm' },
      { exercicioId: 'wall-ball', quantidade: 25, unidade: 'reps', kg: 6 },
    ],
    rondas: 4, descansoSeg: 120,
  };
  const agora = Date.now();
  return [
    { id: novoId(), nome: 'Corrida intervalada', criadaEm: agora, blocos: [intervalos] },
    { id: novoId(), nome: 'Circuito Hyrox', criadaEm: agora + 1, blocos: [circuito] },
  ];
}

export const NOMES_MODALIDADE_CURTOS: Record<ModalidadeCombate, string> = { muaythai: 'Muay Thai', bjj: 'BJJ', boxe: 'Boxe', kickboxing: 'Kickboxing', outra: 'Combate' };

/** Rotina com um Bloco de combate (ex.: treino de Muay Thai à noite). */
export function rotinaCombate(modalidade: ModalidadeCombate): Rotina {
  const bloco: BlocoCombate = {
    id: novoId(), formato: 'combate', parte: 'principal', modalidade,
    tipo: modalidade === 'bjj' ? 'rolo' : 'aula', rondas: modalidade === 'bjj' ? 6 : 5,
    rondaSeg: modalidade === 'bjj' ? 300 : 180, descansoSeg: 60,
  };
  return { id: novoId(), nome: `${NOMES_MODALIDADE_CURTOS[modalidade]}`, criadaEm: Date.now(), blocos: [bloco] };
}

export interface OpcoesPrograma {
  nome?: string;
  objetivo: Objetivo;
  nivel: NivelTreino;
  divisao: Divisao;
  diasPorSemana: number;
  semanas: number;
  pico?: boolean;
  perfil?: PerfilAtleta;
  /** Rotinas já criadas a reutilizar (por nome da Rotina-modelo), para uma Época não as duplicar. */
  reutilizar?: Map<string, Rotina>;
}

/**
 * Cria um Programa e as Rotinas novas de que precisa.
 * Os dias seguem a divisão pela ordem (ex.: Push A, Pull A, Legs A, Push B…), repetindo se houver mais dias que Rotinas.
 * No Objetivo Hyrox, os dias de força ganham uma 2.ª Sessão de condicionamento (corrida intervalada ou circuito).
 */
export function criarPrograma(o: OpcoesPrograma, biblioteca: Exercicio[]): { programa: Programa; rotinas: Rotina[] } {
  const dias = Math.max(1, Math.min(7, o.diasPorSemana));
  const novas: Rotina[] = [];
  const equipamento = o.perfil?.equipamento ?? [];
  const reutilizar = o.reutilizar ?? new Map<string, Rotina>();
  const sufixo = '';
  const pegar = (chave: string, fazer: () => Rotina) => {
    const existente = reutilizar.get(chave);
    if (existente) return existente;
    const r = fazer();
    reutilizar.set(chave, r);
    novas.push(r);
    return r;
  };
  let diasPrograma: Programa['dias'] = [];
  if (o.divisao !== 'personalizada') {
    const d = DIVISOES[o.divisao];
    diasPrograma = Array.from({ length: dias }, (_, i) => {
      const m = d.rotinas[i % d.rotinas.length];
      const r = pegar(`${o.objetivo}:${o.divisao}:${m.nome}`, () => rotinaDoModelo(m, o.objetivo, equipamento, biblioteca, i % d.rotinas.length, sufixo));
      return { rotinas: [r.id] };
    });
    if (o.objetivo === 'hyrox') {
      const [intervalos, circuito] = rotinasHyrox();
      const ri = pegar('hyrox:intervalos', () => intervalos);
      const rc = pegar('hyrox:circuito', () => circuito);
      diasPrograma = diasPrograma.map((d, i) => ({ rotinas: [...d.rotinas, i % 2 === 0 ? ri.id : rc.id] }));
    }
  } else {
    diasPrograma = Array.from({ length: dias }, () => ({ rotinas: [] }));
  }
  const programa: Programa = {
    id: novoId(),
    nome: o.nome?.trim() || `${NOMES_OBJETIVO[o.objetivo]} · ${NOMES_DIVISAO_PROGRAMA[o.divisao]} ${dias} dias`,
    objetivo: o.objetivo,
    nivel: o.nivel,
    divisao: o.divisao,
    dias: diasPrograma,
    semanas: semanasModelo(o.objetivo, o.nivel, o.semanas, o.pico),
    criadoEm: Date.now(),
    saltados: [],
  };
  return { programa, rotinas: novas };
}

// ---------- Épocas-modelo ----------

export interface FaseEpoca {
  nome: string;
  objetivo: Objetivo;
  semanas: number;
  pico?: boolean;
}

export interface EpocaModelo {
  id: string;
  nome: string;
  descricao: string;
  fases: FaseEpoca[];
}

export const EPOCAS_MODELO: EpocaModelo[] = [
  {
    id: 'forca',
    nome: 'Ganhar força (teste de máximos)',
    descricao: 'Hipertrofia para ganhar músculo, depois força, e um bloco final com Pico para testar máximos na data alvo.',
    fases: [
      { nome: 'Hipertrofia', objetivo: 'hipertrofia', semanas: 6 },
      { nome: 'Força', objetivo: 'forca', semanas: 5 },
      { nome: 'Pico de força', objetivo: 'forca', semanas: 4, pico: true },
    ],
  },
  {
    id: 'hipertrofia',
    nome: 'Ganhar músculo',
    descricao: 'Dois blocos de hipertrofia com um bloco de força pelo meio, para subir as cargas e voltar a crescer.',
    fases: [
      { nome: 'Hipertrofia 1', objetivo: 'hipertrofia', semanas: 6 },
      { nome: 'Força', objetivo: 'forca', semanas: 4 },
      { nome: 'Hipertrofia 2', objetivo: 'hipertrofia', semanas: 6 },
    ],
  },
  {
    id: 'powerbuilding',
    nome: 'Powerbuilding',
    descricao: 'Músculo e força ao mesmo tempo, em dois blocos; o segundo acaba com Pico.',
    fases: [
      { nome: 'Powerbuilding 1', objetivo: 'powerbuilding', semanas: 6 },
      { nome: 'Powerbuilding 2', objetivo: 'powerbuilding', semanas: 5, pico: true },
    ],
  },
  {
    id: 'hyrox',
    nome: 'Preparar uma prova Hyrox',
    descricao: 'Base de força, depois preparação específica (força mais corrida e circuitos) e taper na semana da prova.',
    fases: [
      { nome: 'Base de força', objetivo: 'forca', semanas: 4 },
      { nome: 'Específico Hyrox', objetivo: 'hyrox', semanas: 6 },
      { nome: 'Taper Hyrox', objetivo: 'hyrox', semanas: 3, pico: true },
    ],
  },
];

export const totalSemanas = (fases: { semanas: number }[]) => fases.reduce((t, f) => t + f.semanas, 0);

/** Datas planeadas de cada Programa de uma Época: seguidos, a acabar na data alvo (ou a começar no início). */
export function datasDaEpoca(
  programas: { semanas: unknown[] }[],
  opcoes: { inicio?: number; dataAlvo?: number },
): { inicio: number; fim: number }[] {
  const semana = 7 * 86400_000;
  const total = programas.reduce((t, p) => t + p.semanas.length, 0);
  let t = opcoes.inicio ?? (opcoes.dataAlvo != null ? opcoes.dataAlvo - total * semana + 86400_000 : Date.now());
  return programas.map((p) => {
    const inicio = t;
    t += p.semanas.length * semana;
    return { inicio, fim: t - 86400_000 };
  });
}

/** Segunda-feira mais próxima (hoje, se for segunda) às 00:00, para começar uma Época. */
export function proximaSegunda(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + ((8 - x.getDay()) % 7));
  return x.getTime();
}
