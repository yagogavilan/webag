import { getAppVersion, getPublicMaintenance, type AppVersionStatus, type GetAppVersionPlatform, type MaintenanceStatus } from '@webag/shared';
import { request } from './http';

/** Modo manutenção (WB-121), público e com cache de 15 s no servidor. Sem login: vale até na tela de entrada. */
export const fetchMaintenance = (signal?: AbortSignal): Promise<MaintenanceStatus> =>
  request((init) => getPublicMaintenance(init), { auth: 'none', retry: true, ...(signal ? { signal } : {}) });

/** Versão mínima do app (WB-406 C5), público e com cache de 60 s no servidor. Chamada ao abrir e ao voltar ao app. */
export const fetchAppVersion = (platform: GetAppVersionPlatform, version: string, signal?: AbortSignal): Promise<AppVersionStatus> =>
  request((init) => getAppVersion({ platform, version }, init), { auth: 'none', ...(signal ? { signal } : {}) });
