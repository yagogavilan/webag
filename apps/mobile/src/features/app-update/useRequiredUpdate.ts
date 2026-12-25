import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { fetchAppVersion } from '../../api/config-api';

const KEY = 'webag.update.v1';

export interface RequiredUpdate {
  downloadUrl: string | null;
}

/** Só link https é aberto: o endereço vem do servidor e leva a instalar um app (SEC-236). */
export const safeDownloadUrl = (raw: string | null | undefined): string | null => (typeof raw === 'string' && /^https:\/\//i.test(raw) ? raw : null);

/**
 * "Atualize o app" (WB-406 C5): quem decide se a versão ainda serve é o servidor. Sem resposta, o app segue normal (falha a favor
 * do uso). Depois que o servidor exigiu a atualização, a exigência fica gravada para aquela versão: modo avião não libera o app.
 */
export function useRequiredUpdate(): RequiredUpdate | null {
  const platform = Platform.OS === 'android' || Platform.OS === 'ios' ? Platform.OS : null;
  const version = Constants.expoConfig?.version ?? null;
  const enabled = platform !== null && version !== null;
  const query = useQuery({
    queryKey: ['app-version', platform, version],
    queryFn: ({ signal }) => fetchAppVersion(platform ?? 'android', version ?? '', signal),
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: 'always',
    retry: 1,
  });
  const [stored, setStored] = useState<RequiredUpdate | null>(null);
  const status = query.data;

  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(KEY)
      .then((raw) => {
        const saved = raw ? (JSON.parse(raw) as { version?: string; downloadUrl?: string | null }) : null;
        if (alive && saved && saved.version === version) setStored({ downloadUrl: safeDownloadUrl(saved.downloadUrl) });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [version]);

  useEffect(() => {
    if (!status) return;
    if (status.updateRequired) void AsyncStorage.setItem(KEY, JSON.stringify({ version, downloadUrl: status.downloadUrl })).catch(() => undefined);
    else void AsyncStorage.removeItem(KEY).catch(() => undefined);
  }, [status, version]);

  if (!enabled) return null;
  // a resposta do servidor manda; sem ela, vale o que foi gravado
  if (status) return status.updateRequired ? { downloadUrl: safeDownloadUrl(status.downloadUrl) } : null;
  return stored;
}
