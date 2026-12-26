import { useEffect, useState } from 'react';
import { AccessibilityInfo, AppState, Platform } from 'react-native';
import { useReducedMotion } from '../../lib/useReducedMotion';
import { useOnline } from '../../lib/useOnline';

/** Intervalo da troca automática (DEC-151) e a folga depois de o cliente tocar (spec v1.2 §1.1). */
export const BANNER_INTERVAL_MS = 5_000;
export const BANNER_RESUME_MS = 8_000;

/** "Pausar" vale pela sessão do app (WCAG 2.2.2), inclusive se a Início for remontada. */
let sessionPaused = false;
export const resetBannerPause = (): void => {
  sessionPaused = false;
};

function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    // o react-native-web não sabe detectar leitor de tela e responde sempre "ligado": lá vale a pausa e o "reduzir movimento"
    if (Platform.OS === 'web') return;
    let alive = true;
    void AccessibilityInfo.isScreenReaderEnabled?.()
      ?.then((v) => alive && setOn(Boolean(v)))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);
  return on;
}

function useAppActive(): boolean {
  const [active, setActive] = useState(true);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => sub?.remove();
  }, []);
  return active;
}

export interface AutoplayOptions {
  count: number;
  index: number;
  /** Carrossel visível (tela em foco e não rolado para fora). */
  visible: boolean;
  /** Dedo na tela ou arrastando. */
  touching: boolean;
  /** Muda a cada toque solto: a próxima troca espera a folga maior. */
  touchedAt: number;
  onAdvance: () => void;
}

/**
 * Troca automática com travas: não roda com "reduzir movimento", leitor de tela, sem conexão, 1 banner, app em segundo plano,
 * fora da tela, dedo na tela ou depois de "Pausar". Um `setTimeout` por banner (sem intervalo solto).
 */
export function useBannerAutoplay({ count, index, visible, touching, touchedAt, onAdvance }: AutoplayOptions) {
  const reduced = useReducedMotion();
  const reader = useScreenReader();
  const appActive = useAppActive();
  const online = useOnline();
  const [paused, setPaused] = useState(sessionPaused);
  const [resumeFor, setResumeFor] = useState(0);

  /** Sem movimento automático não há o que pausar: o botão some. */
  const possible = count > 1 && !reduced && !reader;
  const running = possible && !paused && visible && appActive && online && !touching;

  useEffect(() => {
    if (!running) return;
    const delay = touchedAt > resumeFor ? BANNER_RESUME_MS : BANNER_INTERVAL_MS;
    const timer = setTimeout(() => {
      setResumeFor(touchedAt);
      onAdvance();
    }, delay);
    return () => clearTimeout(timer);
  }, [running, index, touchedAt, resumeFor, onAdvance]);

  const toggle = () => {
    sessionPaused = !paused;
    setPaused(!paused);
  };

  return { paused, possible, toggle };
}
