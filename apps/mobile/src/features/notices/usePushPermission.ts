import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getPushStatus, syncPushRegistration, type PushStatus } from '../notifications/push';

/**
 * Permissão de aviso do aparelho, relida quando o app volta para a frente (o cliente pode ter ido aos ajustes). Se ela passou a valer,
 * registra o aparelho. `null` = ainda não sabemos (nada de aviso piscando).
 */
export function usePushPermission(enabled: boolean): { status: PushStatus | null; setStatus: (s: PushStatus) => void } {
  const [status, setStatus] = useState<PushStatus | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const apply = (next: PushStatus) => {
      if (!alive) return;
      setStatus((previous) => {
        if (previous !== null && previous !== 'granted' && next === 'granted') void syncPushRegistration();
        return next;
      });
    };
    void getPushStatus().then(apply);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPushStatus().then(apply);
    });
    return () => {
      alive = false;
      sub?.remove();
    };
  }, [enabled]);

  return { status, setStatus };
}
