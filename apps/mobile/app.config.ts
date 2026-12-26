import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ExpoConfig } from 'expo/config';

/** Cor de marca lida do tema ativo de packages/tokens (fonte única; ícone e splash usam a mesma). */
function readBrand(): string {
  const dir = join(__dirname, '..', '..', 'packages', 'tokens');
  const theme = (JSON.parse(readFileSync(join(dir, 'tokens.json'), 'utf8')) as { $theme: string }).$theme;
  const file = JSON.parse(readFileSync(join(dir, 'theme', `${theme}.json`), 'utf8')) as {
    color: { brand: Record<string, string> };
  };
  return file.color.brand['500'] as string;
}
const BRAND = readBrand();

/**
 * Credencial do push no Android (FCM, projeto Firebase do fundador). NUNCA vai para o git: no EAS é uma variável do tipo arquivo
 * `GOOGLE_SERVICES_JSON`; na máquina, um `apps/mobile/google-services.json` ignorado pelo git. Sem nenhum dos dois o app é
 * construído normalmente, só sem push no Android. No iPhone o push usa o APNs da conta Apple, configurado pelo EAS.
 */
export function googleServicesFile(env: Record<string, string | undefined> = process.env, exists: (path: string) => boolean = existsSync): string | undefined {
  if (env.GOOGLE_SERVICES_JSON) return env.GOOGLE_SERVICES_JSON;
  return exists(join(__dirname, 'google-services.json')) ? './google-services.json' : undefined;
}
const GOOGLE_SERVICES = googleServicesFile();

/**
 * Build de loja (EAS preview/production) com `EXPO_PUBLIC_WEB_URL` ou `EXPO_PUBLIC_API_URL` ausente, de exemplo ("SEU-DOMINIO") ou
 * inseguro embutiria um endereço errado nos termos, na política, nas licenças, no cartão e em toda chamada à API (DEC-055: "senão o
 * cartão abre localhost"; SEC-172). Falha o build em vez de publicar.
 */
export function assertPublicUrl(name: string, profile: string | undefined, url: string | undefined): void {
  if (profile !== 'preview' && profile !== 'production') return;
  const bad = !url || /SEU-DOMINIO|localhost|127\.0\.0\.1|10\.0\.2\.2/i.test(url) || !/^https:\/\//i.test(url);
  if (bad) throw new Error(`${name} inválida para o perfil ${profile}: informe o domínio real com https:// (eas.json ou EAS Environment Variables; ver docs/deploy/guia-deploy.md).`);
}
assertPublicUrl('EXPO_PUBLIC_WEB_URL', process.env.EAS_BUILD_PROFILE, process.env.EXPO_PUBLIC_WEB_URL);
assertPublicUrl('EXPO_PUBLIC_API_URL', process.env.EAS_BUILD_PROFILE, process.env.EXPO_PUBLIC_API_URL);

/**
 * Configuração do app. Tudo aqui é embutido no binário (público): nada de segredo.
 * Variáveis por ambiente: EXPO_PUBLIC_* (infra/env.example no dev; EAS Environment Variables nos builds, ver eas.json e
 * docs/deploy/checklist-publicacao-lojas.md). Ícone, splash e ícone adaptativo: assets/ (pnpm --filter @webag/mobile assets; símbolo v4a de docs/design/logo).
 */
const config: ExpoConfig = {
  name: 'Webag',
  slug: 'webag',
  scheme: 'webag',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  // 1024x1024 sem transparência (exigência da App Store; a Play usa o ícone adaptativo abaixo).
  icon: './assets/icon.png',
  // Preenchido pelo `eas init` (id do projeto no Expo, não é segredo). Também aceito por variável: EAS_PROJECT_ID.
  extra: process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {},
  ios: {
    bundleIdentifier: 'br.com.webag.app',
    supportsTablet: false,
    // O app só usa criptografia padrão (HTTPS): evita a pergunta de conformidade de exportação a cada envio à App Store.
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      // SEC-179 / minimização: o sistema entrega localização aproximada por padrão (o app só precisa do bairro e da cidade). Com
      // isso o App Privacy declara Coarse Location, igual ao Android (ACCESS_FINE_LOCATION bloqueada). Ver inventario-lojas.md §5.
      NSLocationDefaultAccuracyReduced: true,
    },
  },
  android: {
    // Edge-to-edge é obrigatório no SDK atual: telas usam safe areas.
    package: 'br.com.webag.app',
    ...(GOOGLE_SERVICES ? { googleServicesFile: GOOGLE_SERVICES } : {}),
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      monochromeImage: './assets/adaptive-monochrome.png',
      backgroundColor: BRAND,
    },
    // SEC-012 / MASVS-STORAGE (revisão Onda 1, SEC-120): sem backup automático no Google Drive. Endereços (AsyncStorage) e o
    // id do aparelho não saem do aparelho; o SecureStore restaurado em outro aparelho não decifra e só geraria erro.
    allowBackup: false,
    // Só localização aproximada, só durante o uso (SEC-084, minimização). Revisar se o MapPinPicker exigir ponto preciso.
    blockedPermissions: [
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
    ],
  },
  plugins: [
    'expo-router',
    'expo-font',
    // Splash (identidade v2): fundo na cor de marca, símbolo v4a branco (~115 px) centralizado.
    [
      'expo-splash-screen',
      { image: './assets/splash-icon.png', imageWidth: 240, backgroundColor: BRAND },
    ],
    'expo-secure-store',
    ['expo-notifications', { color: BRAND }],
    // Câmera só para a foto do defeito na troca; a galeria usa o seletor do sistema (sem permissão ampla).
    ['expo-image-picker', { cameraPermission: 'O Webag usa a câmera só para você fotografar o defeito de um produto no pedido de troca.', photosPermission: false, microphonePermission: false }],
    [
      'expo-location',
      {
        // Texto do diálogo do sistema. O app explica o motivo ANTES, em tela própria (design-system.md §5.6).
        locationWhenInUsePermission:
          'O Webag usa sua localização só enquanto o app está aberto, para mostrar as lojas que entregam perto de você.',
        isAndroidBackgroundLocationEnabled: false,
        isIosBackgroundLocationEnabled: false,
      },
    ],
  ],
  // Navegador (`pnpm web`, ou o Safari do iPhone via `pnpm iphone`): public/index.html e public/manifest.json (gerado por `pnpm assets:pwa`) dão o
  // ícone, o nome e a abertura em tela cheia de "Adicionar à Tela de Início". A cor da barra do navegador vem daqui.
  web: { bundler: 'metro', name: 'Webag', shortName: 'Webag', lang: 'pt-BR', themeColor: BRAND },
  experiments: { typedRoutes: true },
};

export default config;
