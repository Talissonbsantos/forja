import type { Drill, ModalidadeCombate } from './db';
import { slug } from './biblioteca';

// Biblioteca base de Drills (sem vídeos), em português de Portugal, com o termo inglês ou brasileiro
// entre parênteses quando é esse o nome que se ouve no ginásio.

const MT: [string, string][] = [
  ['Jab, direto, pontapé circular', 'Combinações'],
  ['Jab, pontapé circular de trás', 'Combinações'],
  ['Teep (pontapé frontal)', 'Golpes'],
  ['Pontapé circular ao corpo', 'Golpes'],
  ['Pontapé baixo (low kick)', 'Golpes'],
  ['Joelhada em frente', 'Golpes'],
  ['Cotovelada horizontal', 'Golpes'],
  ['Cotovelada descendente', 'Golpes'],
  ['Bloqueio de pontapé (check)', 'Defesa'],
  ['Recuo e contra com pontapé', 'Defesa'],
  ['Apanhar pontapé e varrer', 'Defesa'],
  ['Controlo de pescoço no clinch', 'Clinch'],
  ['Joelhadas no clinch', 'Clinch'],
  ['Desequilíbrios no clinch', 'Clinch'],
  ['Trabalho de pés e ângulos', 'Movimento'],
];

const BOXE: [string, string][] = [
  ['Jab', 'Golpes'],
  ['Jab, direto (1-2)', 'Combinações'],
  ['Jab, direto, gancho (1-2-3)', 'Combinações'],
  ['1-2-3-2', 'Combinações'],
  ['Uppercut', 'Golpes'],
  ['Gancho ao corpo', 'Golpes'],
  ['Corpo e cabeça', 'Combinações'],
  ['Esquiva lateral (slip)', 'Defesa'],
  ['Pêndulo (bob and weave)', 'Defesa'],
  ['Bloqueio e contra', 'Defesa'],
  ['Defesa de braço (shoulder roll)', 'Defesa'],
  ['Trabalho de pés: entrar e sair', 'Movimento'],
  ['Pivô e mudança de ângulo', 'Movimento'],
  ['Corte de ringue', 'Movimento'],
];

const BJJ: [string, string][] = [
  ['Fuga de quadril (shrimp)', 'Movimentos base'],
  ['Levantar técnico (technical stand-up)', 'Movimentos base'],
  ['Ponte e rolamento (upa)', 'Fugas'],
  ['Fuga de montada com cotovelo e joelho', 'Fugas'],
  ['Fuga do cem quilos (side control)', 'Fugas'],
  ['Retenção de guarda', 'Guarda'],
  ['Raspagem de tesoura', 'Raspagens'],
  ['Raspagem de gancho (hook sweep)', 'Raspagens'],
  ['Raspagem de pêndulo', 'Raspagens'],
  ['Passagem toreando', 'Passagens'],
  ['Passagem de joelho (knee slice)', 'Passagens'],
  ['Passagem por baixo (over-under)', 'Passagens'],
  ['Armlock da guarda', 'Finalizações'],
  ['Triângulo', 'Finalizações'],
  ['Kimura', 'Finalizações'],
  ['Omoplata', 'Finalizações'],
  ['Mata-leão (estrangulamento por trás)', 'Finalizações'],
  ['Estrangulamento de gola cruzada', 'Finalizações'],
  ['Tomada das costas', 'Transições'],
  ['Montada a partir do cem quilos', 'Transições'],
  ['Queda: double leg', 'Quedas'],
  ['Queda: single leg', 'Quedas'],
];

const KICK: [string, string][] = [
  ['Jab, direto, pontapé baixo', 'Combinações'],
  ['Pontapé circular alto', 'Golpes'],
  ['Pontapé lateral', 'Golpes'],
  ['Pontapé de gancho (hook kick)', 'Golpes'],
];

const criar = (modalidade: ModalidadeCombate, linhas: [string, string][]): Drill[] =>
  linhas.map(([nome, categoria]) => ({ id: `${modalidade}-${slug(nome)}`, nome, modalidade, categoria }));

export const DRILLS_BASE: Drill[] = [...criar('muaythai', MT), ...criar('boxe', BOXE), ...criar('bjj', BJJ), ...criar('kickboxing', KICK)];
