import type { Exercicio } from './db';

// Biblioteca base em português de Portugal: [nome, músculo principal, equipamento, padrão de movimento].
type Linha = [string, string, string, string];

const EH = 'Empurrar horizontal';
const EV = 'Empurrar vertical';
const PH = 'Puxar horizontal';
const PV = 'Puxar vertical';
const AG = 'Agachamento';
const DA = 'Dobradiça de anca';
const LU = 'Unilateral de pernas';
const IS = 'Isolamento';
const CO = 'Core';
const TR = 'Transporte';
const OL = 'Olímpico';
const CA = 'Cardio';
const MO = 'Mobilidade';

const LINHAS: Linha[] = [
  // Peito
  ['Supino com barra', 'Peito', 'Barra', EH],
  ['Supino inclinado com barra', 'Peito', 'Barra', EH],
  ['Supino declinado com barra', 'Peito', 'Barra', EH],
  ['Supino com halteres', 'Peito', 'Halteres', EH],
  ['Supino inclinado com halteres', 'Peito', 'Halteres', EH],
  ['Supino declinado com halteres', 'Peito', 'Halteres', EH],
  ['Supino na Smith', 'Peito', 'Smith', EH],
  ['Supino inclinado na Smith', 'Peito', 'Smith', EH],
  ['Supino na máquina', 'Peito', 'Máquina', EH],
  ['Supino com pega fechada', 'Tríceps', 'Barra', EH],
  ['Aberturas com halteres', 'Peito', 'Halteres', IS],
  ['Aberturas inclinadas com halteres', 'Peito', 'Halteres', IS],
  ['Peck deck', 'Peito', 'Máquina', IS],
  ['Cruzamento na polia', 'Peito', 'Polia', IS],
  ['Cruzamento na polia baixa', 'Peito', 'Polia', IS],
  ['Flexões', 'Peito', 'Peso corporal', EH],
  ['Flexões com lastro', 'Peito', 'Peso corporal', EH],
  ['Flexões inclinadas', 'Peito', 'Peso corporal', EH],
  ['Flexões declinadas', 'Peito', 'Peso corporal', EH],
  ['Fundos nas paralelas', 'Peito', 'Peso corporal', EV],
  ['Pullover com halter', 'Peito', 'Halteres', IS],
  // Costas
  ['Elevações', 'Costas', 'Peso corporal', PV],
  ['Elevações com lastro', 'Costas', 'Peso corporal', PV],
  ['Elevações em supinação', 'Costas', 'Peso corporal', PV],
  ['Elevações com pega neutra', 'Costas', 'Peso corporal', PV],
  ['Puxada à frente', 'Costas', 'Polia', PV],
  ['Puxada com pega fechada', 'Costas', 'Polia', PV],
  ['Puxada com pega neutra', 'Costas', 'Polia', PV],
  ['Puxada unilateral na polia', 'Costas', 'Polia', PV],
  ['Pullover na polia', 'Costas', 'Polia', IS],
  ['Remada curvada com barra', 'Costas', 'Barra', PH],
  ['Remada Pendlay', 'Costas', 'Barra', PH],
  ['Remada com halter unilateral', 'Costas', 'Halteres', PH],
  ['Remada com halteres no banco inclinado', 'Costas', 'Halteres', PH],
  ['Remada sentada na polia', 'Costas', 'Polia', PH],
  ['Remada na máquina', 'Costas', 'Máquina', PH],
  ['Remada em T', 'Costas', 'Barra', PH],
  ['Remada invertida', 'Costas', 'Peso corporal', PH],
  ['Remada Meadows', 'Costas', 'Barra', PH],
  ['Remada Seal', 'Costas', 'Barra', PH],
  ['Encolhimentos com barra', 'Trapézio', 'Barra', IS],
  ['Encolhimentos com halteres', 'Trapézio', 'Halteres', IS],
  ['Hiperextensões', 'Lombar', 'Peso corporal', DA],
  ['Bom dia', 'Lombar', 'Barra', DA],
  // Ombros
  ['Press militar com barra', 'Ombros', 'Barra', EV],
  ['Press militar sentado com barra', 'Ombros', 'Barra', EV],
  ['Press de ombros com halteres', 'Ombros', 'Halteres', EV],
  ['Press Arnold', 'Ombros', 'Halteres', EV],
  ['Press de ombros na máquina', 'Ombros', 'Máquina', EV],
  ['Push press', 'Ombros', 'Barra', EV],
  ['Landmine press', 'Ombros', 'Barra', EV],
  ['Pino com flexões', 'Ombros', 'Peso corporal', EV],
  ['Elevações laterais', 'Ombros', 'Halteres', IS],
  ['Elevações laterais na polia', 'Ombros', 'Polia', IS],
  ['Elevações laterais na máquina', 'Ombros', 'Máquina', IS],
  ['Elevações frontais', 'Ombros', 'Halteres', IS],
  ['Aberturas invertidas com halteres', 'Ombros', 'Halteres', IS],
  ['Peck deck invertido', 'Ombros', 'Máquina', IS],
  ['Face pull', 'Ombros', 'Polia', PH],
  ['Remada alta', 'Ombros', 'Barra', PV],
  ['Rotação externa na polia', 'Ombros', 'Polia', IS],
  // Bíceps
  ['Curl com barra', 'Bíceps', 'Barra', IS],
  ['Curl com barra EZ', 'Bíceps', 'Barra EZ', IS],
  ['Curl com halteres', 'Bíceps', 'Halteres', IS],
  ['Curl martelo', 'Bíceps', 'Halteres', IS],
  ['Curl inclinado com halteres', 'Bíceps', 'Halteres', IS],
  ['Curl concentrado', 'Bíceps', 'Halteres', IS],
  ['Curl no banco Scott', 'Bíceps', 'Barra EZ', IS],
  ['Curl na polia', 'Bíceps', 'Polia', IS],
  ['Curl Bayesian na polia', 'Bíceps', 'Polia', IS],
  ['Curl na máquina', 'Bíceps', 'Máquina', IS],
  ['Curl invertido', 'Antebraço', 'Barra EZ', IS],
  ['Flexão de punho', 'Antebraço', 'Halteres', IS],
  ['Extensão de punho', 'Antebraço', 'Halteres', IS],
  // Tríceps
  ['Tríceps na polia com barra', 'Tríceps', 'Polia', IS],
  ['Tríceps na polia com corda', 'Tríceps', 'Polia', IS],
  ['Extensão de tríceps acima da cabeça na polia', 'Tríceps', 'Polia', IS],
  ['Extensão de tríceps acima da cabeça com halter', 'Tríceps', 'Halteres', IS],
  ['Testa com barra EZ', 'Tríceps', 'Barra EZ', IS],
  ['Testa com halteres', 'Tríceps', 'Halteres', IS],
  ['Coice de tríceps', 'Tríceps', 'Halteres', IS],
  ['Fundos no banco', 'Tríceps', 'Peso corporal', EV],
  ['Fundos na máquina', 'Tríceps', 'Máquina', EV],
  ['JM press', 'Tríceps', 'Barra', EH],
  // Quadríceps
  ['Agachamento com barra', 'Quadríceps', 'Barra', AG],
  ['Agachamento frontal', 'Quadríceps', 'Barra', AG],
  ['Agachamento com pausa', 'Quadríceps', 'Barra', AG],
  ['Agachamento box', 'Quadríceps', 'Barra', AG],
  ['Agachamento na Smith', 'Quadríceps', 'Smith', AG],
  ['Agachamento goblet', 'Quadríceps', 'Kettlebell', AG],
  ['Agachamento hack', 'Quadríceps', 'Máquina', AG],
  ['Agachamento pendular', 'Quadríceps', 'Máquina', AG],
  ['Belt squat', 'Quadríceps', 'Máquina', AG],
  ['Leg press', 'Quadríceps', 'Máquina', AG],
  ['Extensão de pernas', 'Quadríceps', 'Máquina', IS],
  ['Agachamento búlgaro', 'Quadríceps', 'Halteres', LU],
  ['Afundos com halteres', 'Quadríceps', 'Halteres', LU],
  ['Afundos com barra', 'Quadríceps', 'Barra', LU],
  ['Afundos a andar', 'Quadríceps', 'Halteres', LU],
  ['Subida ao banco', 'Quadríceps', 'Halteres', LU],
  ['Sissy squat', 'Quadríceps', 'Peso corporal', IS],
  ['Agachamento pistola', 'Quadríceps', 'Peso corporal', LU],
  // Posteriores e glúteos
  ['Peso morto', 'Posteriores', 'Barra', DA],
  ['Peso morto sumo', 'Glúteos', 'Barra', DA],
  ['Peso morto romeno', 'Posteriores', 'Barra', DA],
  ['Peso morto romeno com halteres', 'Posteriores', 'Halteres', DA],
  ['Peso morto com pernas rígidas', 'Posteriores', 'Barra', DA],
  ['Peso morto com trap bar', 'Glúteos', 'Trap bar', DA],
  ['Peso morto com défice', 'Posteriores', 'Barra', DA],
  ['Rack pull', 'Costas', 'Barra', DA],
  ['Peso morto romeno unilateral', 'Posteriores', 'Halteres', DA],
  ['Curl femoral deitado', 'Posteriores', 'Máquina', IS],
  ['Curl femoral sentado', 'Posteriores', 'Máquina', IS],
  ['Curl nórdico', 'Posteriores', 'Peso corporal', IS],
  ['Hip thrust com barra', 'Glúteos', 'Barra', DA],
  ['Hip thrust na máquina', 'Glúteos', 'Máquina', DA],
  ['Ponte de glúteos', 'Glúteos', 'Peso corporal', DA],
  ['Coice de glúteo na polia', 'Glúteos', 'Polia', IS],
  ['Abdução de anca na máquina', 'Glúteos', 'Máquina', IS],
  ['Adução de anca na máquina', 'Adutores', 'Máquina', IS],
  ['Swing com kettlebell', 'Glúteos', 'Kettlebell', DA],
  ['Pull-through na polia', 'Glúteos', 'Polia', DA],
  // Gémeos
  ['Gémeos em pé na máquina', 'Gémeos', 'Máquina', IS],
  ['Gémeos sentado', 'Gémeos', 'Máquina', IS],
  ['Gémeos no leg press', 'Gémeos', 'Máquina', IS],
  ['Gémeos unilateral com halter', 'Gémeos', 'Halteres', IS],
  // Core
  ['Prancha', 'Abdominais', 'Peso corporal', CO],
  ['Prancha lateral', 'Abdominais', 'Peso corporal', CO],
  ['Abdominal na polia', 'Abdominais', 'Polia', CO],
  ['Elevação de pernas suspenso', 'Abdominais', 'Peso corporal', CO],
  ['Elevação de joelhos suspenso', 'Abdominais', 'Peso corporal', CO],
  ['Roda abdominal', 'Abdominais', 'Peso corporal', CO],
  ['Pallof press', 'Abdominais', 'Polia', CO],
  ['Dead bug', 'Abdominais', 'Peso corporal', CO],
  ['Crunch', 'Abdominais', 'Peso corporal', CO],
  ['Crunch na máquina', 'Abdominais', 'Máquina', CO],
  ['Rotação russa', 'Abdominais', 'Peso corporal', CO],
  ['Lenhador na polia', 'Abdominais', 'Polia', CO],
  ['Hollow hold', 'Abdominais', 'Peso corporal', CO],
  // Potência e transporte
  ['Power clean', 'Corpo inteiro', 'Barra', OL],
  ['Hang clean', 'Corpo inteiro', 'Barra', OL],
  ['Power snatch', 'Corpo inteiro', 'Barra', OL],
  ['Clean and jerk', 'Corpo inteiro', 'Barra', OL],
  ['Thruster', 'Corpo inteiro', 'Barra', AG],
  ['Salto à caixa', 'Quadríceps', 'Peso corporal', AG],
  ['Salto com agachamento', 'Quadríceps', 'Peso corporal', AG],
  ['Lançamento de bola medicinal', 'Corpo inteiro', 'Bola medicinal', EH],
  ['Slam com bola medicinal', 'Corpo inteiro', 'Bola medicinal', CO],
  ['Farmer carry', 'Corpo inteiro', 'Halteres', TR],
  ['Suitcase carry', 'Abdominais', 'Halteres', TR],
  ['Sandbag carry', 'Corpo inteiro', 'Sandbag', TR],
  ['Sled push', 'Quadríceps', 'Trenó', TR],
  ['Sled pull', 'Posteriores', 'Trenó', TR],
  ['Turkish get-up', 'Corpo inteiro', 'Kettlebell', CO],
  ['Burpee', 'Corpo inteiro', 'Peso corporal', AG],
  ['Wall ball', 'Corpo inteiro', 'Bola medicinal', AG],
  // Cardio, circuitos e Hyrox
  ['Corrida', 'Corpo inteiro', 'Nenhum', CA],
  ['Remo no ergómetro', 'Corpo inteiro', 'Ergómetro', CA],
  ['SkiErg', 'Corpo inteiro', 'Ergómetro', CA],
  ['Bicicleta de ar', 'Corpo inteiro', 'Ergómetro', CA],
  ['Saltos à corda', 'Corpo inteiro', 'Corda', CA],
  ['Duplos à corda', 'Corpo inteiro', 'Corda', CA],
  ['Burpee com salto em comprimento', 'Corpo inteiro', 'Peso corporal', AG],
  ['Afundos com sandbag', 'Quadríceps', 'Sandbag', LU],
  ['Pull-up kipping', 'Dorsais', 'Peso corporal', PV],
  ['Toes to bar', 'Abdominais', 'Peso corporal', CO],
  ['Box jump over', 'Quadríceps', 'Peso corporal', AG],
  // Mobilidade e aquecimento articular
  ['Círculos de braços', 'Ombros', 'Peso corporal', MO],
  ['Rotação de ombros com bastão', 'Ombros', 'Bastão', MO],
  ['Deslizamentos na parede', 'Ombros', 'Peso corporal', MO],
  ['Rotação torácica a 4 apoios', 'Costas', 'Peso corporal', MO],
  ['Gato-camelo', 'Costas', 'Peso corporal', MO],
  ['Círculos de anca', 'Glúteos', 'Peso corporal', MO],
  ['Mobilidade de anca 90/90', 'Glúteos', 'Peso corporal', MO],
  ['Abertura de anca (alongamento do maior do mundo)', 'Corpo inteiro', 'Peso corporal', MO],
  ['Agachamento profundo com pausa', 'Quadríceps', 'Peso corporal', MO],
  ['Balanços de perna', 'Glúteos', 'Peso corporal', MO],
  ['Mobilidade de tornozelo ao joelho na parede', 'Gémeos', 'Peso corporal', MO],
  ['Rotação de punhos e tornozelos', 'Corpo inteiro', 'Peso corporal', MO],
  ['Rotação de pescoço', 'Corpo inteiro', 'Peso corporal', MO],
  ['Alongamento de flexores da anca', 'Quadríceps', 'Peso corporal', MO],
  ['Alongamento de posteriores', 'Posteriores', 'Peso corporal', MO],
  ['Alongamento de peito na parede', 'Peito', 'Peso corporal', MO],
  ['Postura da criança', 'Costas', 'Peso corporal', MO],
  ['Rolo de espuma', 'Corpo inteiro', 'Rolo', MO],
];

export const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

export const EXERCICIOS_BASE: Exercicio[] = LINHAS.map(([nome, musculo, equipamento, padrao]) => ({
  id: slug(nome),
  nome,
  musculo,
  equipamento,
  padrao,
}));

export const MUSCULOS = [...new Set(LINHAS.map((l) => l[1]))];
export const EQUIPAMENTOS = [...new Set(LINHAS.map((l) => l[2]))];
export const PADROES = [...new Set(LINHAS.map((l) => l[3]))];
