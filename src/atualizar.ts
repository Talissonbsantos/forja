import { registerSW } from 'virtual:pwa-register';

// Mantém a PWA atualizada. No iPhone, uma app aberta pelo ícone muitas vezes só "acorda" em vez de arrancar de novo,
// e assim nunca procurava versões novas. Aqui procura ao abrir, sempre que volta ao ecrã e de hora a hora;
// quando há versão nova, recarrega (os dados e uma Sessão em curso ficam guardados no iPhone).
export function manterAtualizada() {
  if (!('serviceWorker' in navigator)) return;
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registo) {
      if (!registo) return;
      const procurar = () => {
        if (navigator.onLine) registo.update().catch(() => {});
      };
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && procurar());
      setInterval(procurar, 60 * 60 * 1000);
    },
  });
}

/** Versão publicada: data do build, para confirmar no Perfil que a atualização chegou. */
export const VERSAO = __VERSAO__;
