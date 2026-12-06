// Sons da Sessão (só tocam com a app aberta; o iPhone não deixa uma PWA tocar em segundo plano).

let audio: AudioContext | null = null;

/** Tem de ser chamado num toque do utilizador para o Safari autorizar o som. */
export function prepararSom() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
  } catch {
    audio = null;
  }
}

function tom(freq: number, inicio: number, dur: number) {
  if (!audio) return;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.25, audio.currentTime + inicio);
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + inicio + dur);
  o.connect(g).connect(audio.destination);
  o.start(audio.currentTime + inicio);
  o.stop(audio.currentTime + inicio + dur);
}

/** curto: contagem 3-2-1; longo: muda a fase ou a ronda; fim: acabou o Bloco ou o descanso; aviso: faltam 10 s da ronda. */
export function bip(tipo: 'curto' | 'longo' | 'fim' | 'aviso') {
  if (tipo === 'curto') tom(660, 0, 0.12);
  else if (tipo === 'aviso') [0, 0.15, 0.3].forEach((t) => tom(1320, t, 0.06));
  else if (tipo === 'longo') tom(880, 0, 0.5);
  else [0, 0.25, 0.5].forEach((t) => tom(880, t, 0.2));
}
