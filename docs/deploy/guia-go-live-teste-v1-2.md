# Guia para colocar o teste real do Webag no ar (v1.2)

Para o fundador, usando Windows. Teste fechado: ~10 lojas, ~30 clientes, iPhone e Android, **nada é cobrado**, comissão de 10% simulada (DEC-148, DEC-154, DEC-155). Escrito em 2026-12-25 (WB-420).

- Preços, prazos e telas de terceiros marcados `[HIPÓTESE]` vêm de memória, **não foram conferidos** nesta data. Confira antes de pagar.
- **Nada deste guia foi executado em servidor ou aparelho real.** Se um passo falhar, pare e mande a mensagem de erro ao time (sem o `.env`).
- Detalhes de servidor: [`guia-deploy.md`](guia-deploy.md). Onde os dois divergirem, para o teste vale este.
- Troque sempre `SEU-DOMINIO` (ex.: `webag.com.br`) e `IP_DO_SERVIDOR`.

## 0. Antes de começar: o que o time precisa entregar

Você pode criar as contas (seção 1) desde já. **Não suba o servidor antes dos itens 1 e 2.**

| # | Pendência do time | Situação em 2026-12-25 |
|---|---|---|
| 1 | Versão v1.2 na `main`, com CI verde e G4 (QA e Security, incluindo a parte 2 do escopo e a subida do zero com Docker) | **Não feito.** A v1.2 está só no branch de trabalho |
| 2 | Termos e Política de Privacidade dizendo que é teste, que nada é cobrado, o que a loja vê, como funciona o bloqueio e como pedir revisão | **Não feito.** O app tem a tela "Pedidos, bloqueio e revisão", mas os textos publicados não falam do teste |
| 3 | Gravar no app o seu domínio (`apps/mobile/eas.json`) e o id do projeto Expo (`app.config.ts`) | Depende de você mandar os dois (seção 5.1). Não são segredos |

Depois do item 1, **autorize por escrito** (o time registra em `docs/decisoes.md`). Texto sugerido: "Autorizo colocar no ar o teste fechado da v1.2 e publicar no teste interno da Play e no TestFlight. Estou ciente do SEC-200 (muitas pessoas na mesma rede móvel podem esbarrar no limite de tentativas)."

## 1. O que comprar e criar, nesta ordem

| Ordem | Item | Para quê | Custo `[HIPÓTESE]` | Demora `[HIPÓTESE]` |
|---|---|---|---|---|
| 1 | Apple Developer, conta **individual** | App no iPhone e push | US$ 99/ano (~R$ 550) | 1 a vários dias. Empresa exige D-U-N-S e leva semanas |
| 2 | Google Play Console | Teste interno no Android | US$ 25 uma vez (~R$ 140) | Horas a dias (verificação de identidade) |
| 3 | Domínio `.com.br` (registro.br) | Endereços do sistema | ~R$ 40/ano | Minutos; DNS até algumas horas |
| 4 | Servidor (VPS Ubuntu 24.04, Brasil) | Roda tudo | R$ 40 a 170/mês | Minutos |
| 5 | E-mail transacional (Brevo ou Resend) | Código de confirmação e avisos | R$ 0 no plano grátis | Verificar o domínio: horas |
| 6 | Cloudflare R2 (só backup) | Cópia fora do servidor | R$ 0 até 10 GB (pede cartão) | Minutos |
| 7 | Firebase | Push no Android | R$ 0 | Minutos |
| 8 | Expo (expo.dev) | Gera os apps na nuvem, inclusive o do iPhone, sem Mac | R$ 0 (fila e limite mensal de builds) | Minutos |

**Total:** primeiro mês ~R$ 770 a 900; meses seguintes ~R$ 40 a 170 (câmbio US$ 1 = R$ 5,50).

Opções de servidor (mínimo **2 vCPU, 4 GB de RAM, 40 GB SSD**; o limite é a construção das imagens, não os 30 clientes):

| Opção | Configuração | Preço/mês `[HIPÓTESE]` | Observação |
|---|---|---|---|
| **Hostinger KVM 2** (recomendada), São Paulo | 2 vCPU, 8 GB | R$ 40 a 60 no plano anual promocional; renova mais caro (~R$ 70 a 100) | Mais barata com folga; confira o valor de renovação |
| Locaweb VPS | 2 vCPU, 4 GB | R$ 60 a 120 | Cobrança em real, suporte em português |
| Vultr, São Paulo | 2 vCPU, 4 GB | US$ 20 a 30 (~R$ 110 a 165) | Cobrança por hora, fácil apagar depois do teste |

Use um e-mail seu dedicado ao negócio em todas as contas e ligue a verificação em 2 etapas.

## 2. Servidor

Os comandos "no PC" rodam no **PowerShell** do Windows; os "no servidor", dentro da conexão SSH.

### 2.1 Criar o servidor e apontar o domínio

1. No PC, gere sua chave de acesso (Enter em todas as perguntas, ou defina uma senha):

```powershell
ssh-keygen -t ed25519
```

2. Mostre a chave **pública** e cole no campo "SSH key" ao criar o VPS:

```powershell
Get-Content $HOME\.ssh\id_ed25519.pub
```

3. Crie o VPS com Ubuntu 24.04, região Brasil. Se o provedor tiver firewall, libere só 22, 80 e 443.
4. No DNS do domínio (registro.br > seu domínio > configurar zona), crie **5 registros tipo A** com o IP do servidor: nome em branco (`@`), `api`, `admin`, `lojista`, `arquivos`.
5. Teste cada um até aparecer o IP (no PC):

```powershell
nslookup api.SEU-DOMINIO
```

### 2.2 Preparar o servidor e instalar o Docker

No PC:

```powershell
ssh root@IP_DO_SERVIDOR
```

No servidor, um comando por vez:

```bash
apt update && apt -y upgrade
```

```bash
apt -y install git ufw fail2ban unattended-upgrades openssl
```

```bash
adduser --gecos "" webag
```

(Ele pede uma senha para o usuário `webag`: guarde no gerenciador de senhas.)

```bash
usermod -aG sudo webag
```

```bash
mkdir -p /home/webag/.ssh && cp /root/.ssh/authorized_keys /home/webag/.ssh/ && chown -R webag:webag /home/webag/.ssh
```

```bash
ufw default deny incoming && ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw --force enable
```

```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
```

```bash
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

```bash
curl -fsSL https://get.docker.com | sh
```

```bash
usermod -aG docker webag
```

```bash
exit
```

No PC, entre com o usuário novo (use sempre ele daqui em diante):

```powershell
ssh webag@IP_DO_SERVIDOR
```

Confira (precisa mostrar versão 2.x):

```bash
docker compose version
```

Proteções extras (desligar login por senha): `guia-deploy.md`, seção 12.

### 2.3 Baixar o código

```bash
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -N ""
```

```bash
cat ~/.ssh/id_ed25519.pub
```

Cole a linha em GitHub > `yagogavilan/webag` > Settings > Deploy keys, **sem** "Allow write access".

```bash
git clone git@github.com:yagogavilan/webag.git
```

```bash
cd webag
```

Confira se é a v1.2. Se der "No such file", **pare**: a `main` ainda não tem a versão do teste (seção 0, item 1).

```bash
ls apps/api/drizzle/0070_v12_round_c.sql
```

### 2.4 Segredos e configuração (`.env`)

Este comando cria o `.env` e **sorteia todos os segredos** (`COUPON_FRAUD_HMAC_KEY` inclusive):

```bash
sh infra/scripts/gen-secrets.sh
```

```bash
nano .env
```

Preencha o que está na **seção 3**. Salvar: `Ctrl+O`, Enter; sair: `Ctrl+X`. Depois confira (sem mensagem = ok):

```bash
sh infra/scripts/prod.sh config -q
```

**Guarde uma cópia fora do servidor agora** (no PC, outra janela):

```powershell
scp webag@IP_DO_SERVIDOR:webag/.env "$HOME\Documents\webag-env.txt"
```

Anexe o arquivo ao gerenciador de senhas (Bitwarden, 1Password) e apague-o de Documentos. Sem ele, um servidor novo não abre os dados. Nunca mande o `.env` por chat ou e-mail, nunca coloque no Git.

### 2.5 Subir o sistema e ligar o HTTPS

```bash
sh infra/scripts/prod.sh build
```

(10 a 20 minutos na primeira vez `[HIPÓTESE]`.)

Primeiro o ensaio do certificado:

```bash
sh infra/scripts/init-tls.sh --staging
```

O script termina com o sistema **inteiro** no ar (inclusive o armazenamento das fotos e o `certbot`, que renova o certificado) e mostra a lista de serviços.

Se terminar com "Pronto", o certificado verdadeiro:

```bash
sh infra/scripts/init-tls.sh --force
```

Crie o administrador e os dados base:

```bash
sh infra/scripts/prod.sh run --rm seed
```

Depois apague as linhas `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD` (`nano .env`). Confira os serviços:

```bash
sh infra/scripts/prod.sh ps
```

Tem de aparecer no ar: `postgres`, `redis`, `api`, `web`, `nginx`, `storage`, `certbot` e `backup` (`api`, `web`, `nginx`, `postgres` e `redis` como "healthy"). `migrate` e `storage-init` rodam e saem (só aparecem com `ps -a`, como "Exited (0)"). Se faltar algum: `sh infra/scripts/prod.sh up -d`.

No navegador: `https://api.SEU-DOMINIO/health` responde "ok"; `https://SEU-DOMINIO/privacidade` abre; `https://admin.SEU-DOMINIO/admin/entrar` pede login.

Se a API não subir, este comando diz qual variável está errada:

```bash
sh infra/scripts/prod.sh logs --tail 100 api
```

### 2.6 Backup diário e como restaurar

No R2, crie o bucket **privado** `webag-backups` e uma chave só para ele. Preencha `BACKUP_S3_*` no `.env` e aplique:

```bash
sh infra/scripts/prod.sh up -d backup
```

O backup roda sozinho às 00:15 de Brasília. Faça um agora e confira que aparece no servidor **e** na nuvem:

```bash
sh infra/scripts/prod.sh exec backup backup-all
```

```bash
sh infra/scripts/prod.sh exec backup backup-list
```

**Teste a restauração no primeiro dia e toda semana** (não mexe no banco real; precisa terminar com `TESTE DE RESTAURAÇÃO OK`):

```bash
sh infra/scripts/prod.sh exec backup test-restore
```

**Restaurar de verdade** (apaga o banco atual; perde o que aconteceu depois do backup; chame o time antes):

```bash
sh infra/scripts/prod.sh stop api web
```

```bash
sh infra/scripts/prod.sh exec backup backup-list
```

Se o arquivo só existir na nuvem, baixe (troque `NOME_DO_ARQUIVO` pelo nome listado):

```bash
sh infra/scripts/prod.sh exec backup backup-fetch NOME_DO_ARQUIVO
```

```bash
sh infra/scripts/prod.sh exec backup restore-postgres NOME_DO_ARQUIVO --yes
```

**Obrigatório depois de restaurar**, senão tudo dá `permission denied`:

```bash
sh infra/scripts/prod.sh exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /docker-entrypoint-initdb.d/40-roles-grants.sql'
```

```bash
sh infra/scripts/prod.sh up -d
```

Servidor perdido por inteiro: `guia-deploy.md`, seção 8.5 (use o **mesmo** `.env` guardado e rode o comando de permissões acima).

## 3. O que preencher no `.env`

| Variável | Valor no teste | Como obter |
|---|---|---|
| `API_HOST`, `ADMIN_HOST`, `LOJISTA_HOST`, `FILES_HOST` | `api.`, `admin.`, `lojista.`, `arquivos.` + `SEU-DOMINIO` | Sem `https://` |
| `PUBLIC_HOST` | `SEU-DOMINIO` | Sem `https://` |
| `S3_ENDPOINT` | `https://arquivos.SEU-DOMINIO` | |
| `S3_PUBLIC_URL` | `https://arquivos.SEU-DOMINIO/webag-public` | |
| `S3_INTERNAL_ENDPOINT` | `http://storage:9000` (como vem) | A API grava e apaga por aqui, dentro do servidor. Se apagar a linha, a API não sobe (o log diz o nome da variável) |
| `COMPOSE_PROFILES` | `storage-local` (como vem) | Liga o armazenamento das fotos no próprio servidor |
| `LETSENCRYPT_EMAIL` | Seu e-mail | |
| `APP_ENV` | `production` | Já vem. Não use `staging` |
| **`PAYMENT_PROVIDER`** | **`none`** | Vem como `mercadopago`: **troque** |
| `MP_*` de pagamento (chaves e OAuth) | Vazias | `MP_LEGAL_NAME` é só texto (abaixo) |
| `PUSH_PROVIDER` | `expo` | Vem como `log` (não envia nada): **troque** |
| `APP_DOWNLOAD_HOSTS` | Deixe como vem (página e teste da Play do app Webag) | São os **começos de link** aceitos em "Atualize o app", não domínios. O do TestFlight entra depois (6.5). Não use link do Expo |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Porta `587`; remetente do seu domínio | Painel do Brevo ou Resend (`guia-deploy.md`, 6.3); cadastre no DNS o SPF e o DKIM que ele pedir |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Seu e-mail e uma senha longa | Só no primeiro uso; apague depois |
| `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY`, `BACKUP_S3_SECRET_KEY` | Dados do R2 | Cloudflare > R2 > Manage API tokens |
| `BACKUP_HEARTBEAT_URL` (recomendado) | URL de ping | healthchecks.io, grátis: avisa se o backup parar |
| `COMPANY_LEGAL_NAME`, `COMPANY_CNPJ` | **Apague os valores de exemplo** (deixe vazio) ou ponha os reais | Exemplo gravado nos termos não se apaga |
| `COMPANY_NAME`, `COMPANY_ADDRESS`, `DPO_NAME`, `DPO_EMAIL`, `SUPPORT_EMAIL`, `FORO_COMARCA`, `HOSTING_PROVIDER`, `EMAIL_PROVIDER` | Seus dados reais (`COMPANY_ADDRESS` é o endereço da sede) | Preencha **antes do seed**: ele grava isso dentro dos textos; mudar depois exige publicar versão nova no admin. Vazio sai escrito "a definir" |
| `NEXT_PUBLIC_SUPPORT_WHATSAPP` | WhatsApp de suporte, só dígitos com DDI (ex.: `55` + DDD + número) | Preencha **antes do `build` e do seed**: aparece no painel do lojista e nos textos. `SUPPORT_WHATSAPP` só se o número dos textos for outro |
| `AVISO_MUDANCA_DIAS` | `15` `[HIPÓTESE: proposta do PO, confirmar com advogado]` | Antecedência do aviso de mudança nos Termos do Lojista; antes do seed |
| `MP_LEGAL_NAME` | Razão social do Mercado Pago, copiada dos termos dele, ou vazio | Aparece na Política de Privacidade; vazio sai "a definir". Antes do seed |
| `LEGAL_REVIEWED` | `false` | Só muda com parecer de advogado |

**Sorteados pelo `gen-secrets.sh` (não edite):** `POSTGRES_PASSWORD`, `WEBAG_MIGRATOR_PASSWORD`, `WEBAG_APP_PASSWORD`, `REDIS_PASSWORD`, `JWT_ACCESS_SECRET`, `AUTH_HMAC_KEY`, `CODE_HMAC_KEY`, `RECOVERY_HMAC_KEY`, `MFA_ENC_KEY`, `COUPON_FRAUD_HMAC_KEY` (`_PREVIOUS` fica vazio), `BFF_SHARED_SECRET`, `PAYMENT_TOKEN_ENC_KEY`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `BACKUP_PASSPHRASE`.

Se precisar gerar um à mão:

Senhas de banco, Redis e chave de acesso S3 (só letras e números):

```bash
openssl rand -hex 24
```

Chaves `*_KEY`, `*_SECRET` e a frase do backup (uma diferente para cada):

```bash
openssl rand -base64 48
```

Só `PAYMENT_TOKEN_ENC_KEY`:

```bash
openssl rand -base64 32
```

**Não são variáveis:** `teste_fechado` (nasce **ligado**) e `pagamento_no_app` (com `none` fica **desligado**) são conferidos no admin (6.1). Deixe `GEOCODER_URL` vazio: a localização é marcada pelo aparelho, sem serviço pago.

## 4. Push (Firebase e Apple)

### 4.1 Android (Firebase)

1. https://console.firebase.google.com > criar projeto `webag` (Analytics desligado).
2. Adicionar app **Android** com o pacote `br.com.webag.app`. Baixe o `google-services.json`.
3. Configurações do projeto > Contas de serviço > **Gerar nova chave privada** (outro arquivo JSON). Este é **secreto**.

Os dois arquivos vão para o Expo na seção 5.3. Nenhum vai para o Git.

### 4.2 iPhone (APNs)

Nada a criar antes. Na primeira build do iPhone o Expo pede o login da Apple e pergunta se quer configurar notificações: responda **sim**.

## 5. Gerar os apps e convidar os amigos

### 5.1 Preparar o PC (uma vez)

Instale [Node.js 24 LTS](https://nodejs.org) e [Git for Windows](https://git-scm.com). O time ainda não testou a instalação do projeto no Windows `[HIPÓTESE]`. No PowerShell:

```powershell
npm install -g pnpm@10.28.0 eas-cli
```

Se o PowerShell recusar executar scripts:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

```powershell
git clone https://github.com/yagogavilan/webag.git
```

```powershell
cd webag
```

```powershell
pnpm install
```

```powershell
cd apps\mobile
```

```powershell
eas login
```

```powershell
eas init
```

O `eas init` mostra o **projectId** (pode reclamar que não consegue gravar no arquivo: é esperado). **Mande ao time o projectId e o seu domínio.** Quando o time avisar que gravou:

```powershell
git pull
```

### 5.2 Onde rodar

Todos os comandos `eas` rodam dentro de `webag\apps\mobile`.

### 5.3 Ligar o push no Expo

Troque o caminho pelo do seu arquivo:

```powershell
eas env:create --environment preview --name GOOGLE_SERVICES_JSON --type file --visibility secret --value C:\Users\SEU_USUARIO\Downloads\google-services.json
```

```powershell
eas env:create --environment production --name GOOGLE_SERVICES_JSON --type file --visibility secret --value C:\Users\SEU_USUARIO\Downloads\google-services.json
```

A chave secreta (4.1, passo 3):

```powershell
eas credentials --platform android
```

No menu: perfil `production` > Google Service Account > "Push Notifications (FCM V1)" > enviar o JSON `[HIPÓTESE: nomes do menu mudam]`. Depois guarde o JSON no gerenciador de senhas e apague de Downloads.

### 5.4 Android: primeiro o APK (para você)

```powershell
eas build --profile preview --platform android
```

No fim aparece um link. Abra no celular, permita "instalar apps desconhecidos" e instale. Faça o roteiro da seção 7 antes de convidar alguém.

### 5.5 Android: teste interno da Play (para os amigos)

Atualiza sozinho e não pede "fontes desconhecidas".

```powershell
eas build --profile production --platform android
```

1. Baixe o arquivo `.aab` pelo link.
2. Play Console > Criar app (nome Webag, app, gratuito) > Teste > **Teste interno** > criar versão > enviar o `.aab` (a primeira vez é manual).
3. Aba "Testadores": lista com o Gmail de cada amigo (até 100) `[HIPÓTESE]`. Publique a versão.
4. Copie o **link de participação** e mande aos amigos: aceitam e instalam pela Play.

Quem instalou o APK precisa **desinstalar** antes de instalar pela Play (assinaturas diferentes).

### 5.6 iPhone: TestFlight

```powershell
eas build --profile production --platform ios
```

(Pede Apple ID, código de 2 fatores e, na primeira vez, para criar certificados e a chave de push: aceite.)

```powershell
eas submit --profile production --platform ios
```

1. https://appstoreconnect.apple.com > Webag > TestFlight. Espere o processamento.
2. Crie um grupo de **teste externo** (não use "interno": ele dá aos amigos acesso à sua conta).
3. Preencha "Informações do teste": e-mail de contato, URL `https://SEU-DOMINIO/privacidade`, e-mail e senha de um **convidado de revisão** (crie antes, em 6.6) e a nota: "App de teste fechado para Francisco Morato (SP, Brasil). Nada é cobrado. O pedido só conclui com endereço na região." Anexe um vídeo curto do pedido: o revisor está fora da região `[HIPÓTESE: pode ser pedido]`.
4. Envie para a **revisão beta** (em geral cerca de 1 dia `[HIPÓTESE]`).
5. Ative o **link público** e mande aos amigos: instalam o app "TestFlight" e abrem o link.

Cada build do TestFlight vale 90 dias `[HIPÓTESE]`.

### 5.7 Mensagem para os convidados

> Você foi convidado para testar o Webag. É um **teste: nada é cobrado**. Me mande o **e-mail** que vai usar; só depois crie a conta com esse e-mail e **confirme com o código** que chega nele (olhe o spam). No Android, mande também seu Gmail da Play. Cadastre o endereço **estando em casa** e permita a localização. Aceite as notificações. Dúvidas: (seu WhatsApp).

## 6. Primeiro dia no admin

Entre em `https://admin.SEU-DOMINIO/admin/entrar`, configure o **segundo fator** no app autenticador e **guarde os códigos de recuperação**. Use e-mails diferentes para admin, lojista e cliente.

### 6.1 Conferir o modo de teste

1. **Feature flags** > o cartão do topo precisa dizer "Modo de teste: sem pagamento no app" e "Provedor de pagamento: nenhum".
2. **Teste fechado: Ligada.**
3. **Pagamento no app: Desligada**, travada ("Somente leitura"). É o esperado; não há o que gravar. Quando um dia o provedor mudar, o pagamento só liga se você ligar aqui, com motivo.

### 6.2 Parâmetros

Em **Todos os parâmetros**:

| Parâmetro | Valor | Por quê |
|---|---|---|
| Tempo da loja para aceitar (`loja_aceite_timeout_min`) | **30** (vem 10) | Regra do teste |
| Compensação por atraso (`entrega_compensacao_tipo`) | **nenhuma** | Não há cupom no teste |
| Comissão padrão (`comissao_padrao_pct`) | 10 (conferir) | DEC-154 |
| Pedido mínimo (`pedido_minimo_cents`) | Vem 2000 (R$ 20); ajuste se quiser | |
| Antiabuso | 3 pedidos abertos, R$ 1.000 por pedido, 5 por dia | Padrões; só mude se atrapalhar |
| Teto de loja nova (`loja_nova_pedido_max_cents`) | Vem 50000 (R$ 500) | Vale **o menor** dos dois tetos por pedido; veja abaixo |

**Valor máximo de um pedido:** vale o **menor** dos limites. No teste, toda loja é "nova" (até 30 dias depois de aprovada ou 20 pedidos entregues, o que vier primeiro), então o teto real é **R$ 500** por pedido (`loja_nova_pedido_max_cents`), e não os R$ 1.000 do antiabuso (`pedido_sem_pagamento_max_cents`). Para vender acima de R$ 500 no teste, aumente `loja_nova_pedido_max_cents` (acima de R$ 1.000 não adianta sem aumentar também o do antiabuso).

Não crie cupons.

### 6.3 Cidades e frete (sem isso o pedido não calcula a entrega)

1. **Regiões:** vêm Francisco Morato, Franco da Rocha, Caieiras, Cajamar e Campo Limpo Paulista, com alguns bairros. Confira e complete os bairros em que houver loja ou cliente.
2. **Frete por região** > **Criar tabela padrão**: faixas por distância até 15 km (ex.: até 3 km R$ 5; até 8 km R$ 8; até 15 km R$ 12).

### 6.4 Textos

**Termos e privacidade:** abra e confira que os dados são os seus (nada "a definir" ou "exemplo") e que o texto do teste está lá (seção 0, item 2).

### 6.5 Versão do app

**Versão do app:** deixe a mínima **em branco** no primeiro dia. Quando sair uma correção: distribua o app novo, **espere ele estar disponível** e só então grave a versão mínima (ex.: `0.1.1`) e o link para Android e para iPhone. Errar aqui trava todos na tela "Atualize o app".

O link só é aceito se começar por um dos prefixos de `APP_DOWNLOAD_HOSTS`:

- **Android:** use `https://play.google.com/apps/testing/br.com.webag.app` (já aceito). O link `.../apps/internaltest/número` e o link do APK do Expo são recusados.
- **iPhone:** copie o link público do TestFlight e acrescente-o no `.env`, antes de gravar a versão: `APP_DOWNLOAD_HOSTS=https://play.google.com/store/apps/details?id=br.com.webag.app,https://play.google.com/apps/testing/br.com.webag.app,https://testflight.apple.com/join/SEU-CODIGO` e rode `sh infra/scripts/prod.sh up -d api`.
- Só o domínio (`testflight.apple.com`) não é aceito: a API não sobe e o log diz o motivo.

### 6.6 Convidados (antes de qualquer pessoa criar conta)

**Convidados do teste** > adicione o **e-mail** de: cada cliente, cada dono de loja, cada funcionário de loja, o convidado de revisão da Apple e você mesmo (como cliente). O celular é só anotação: **não** libera ninguém.

- Uma linha = uma pessoa = **uma conta**.
- O convite só vale para quem **confirmar o e-mail** com o código. Antes disso a conta existe, mas não faz pedido.
- Maiúsculas e o apelido `+algo` são ignorados em qualquer e-mail; no Gmail os pontos também. Ex.: `Ana.Silva+loja@gmail.com` é o mesmo convite de `anasilva@gmail.com`.
- E-mail digitado errado no cadastro é recusado como não convidado: é só cadastrar de novo com o certo.
- Se o convidado nunca criou conta e aparece "esse e-mail já tem conta", ele usa **Esqueci a senha**: só o dono do e-mail recebe o código, e isso confirma o e-mail e libera o convite.

### 6.7 Cadastrar e aprovar as lojas

Peça antes a cada loja: CPF (foto do documento, frente e verso, e comprovante de endereço) **ou** CNPJ (cartão CNPJ e documento do responsável); WhatsApp; fotos, preços e estoque. São documentos pessoais: envie só pelo painel, não por chat.

1. A loja (já na lista de convidados) abre `https://lojista.SEU-DOMINIO/lojista/entrar`, cria a conta com o e-mail convidado, confirma o código e faz o cadastro em 3 etapas. **Estando na loja**, toca em "Usar minha localização" e envia para análise.
2. Você, em **Lojas**: confirme a localização (se faltar, informe latitude e longitude copiadas do Google Maps, com motivo), abra os documentos, marque os 6 itens e **Aprovar loja**. Sem localização não aprova.
3. A loja, em **Minha loja**: **Horários e pausa** e **Entrega e retirada**. Em **Produtos**: ao menos 1 ativo. Sem isso ela não aparece ou fica fechada.
4. A loja deixa o painel aberto, com som, para receber o alerta de pedido.

### 6.8 Limites de notificação

**Notificações das lojas:** loja nova nasce com o envio **desligado**. Ligue loja por loja. Padrão: 1 por dia, 2 por semana, 8 por mês (aba "Padrão" muda o geral). Envio só entre 9h e 20h.

### 6.9 Banners e promoções

**Banners e destaques:** imagem 1200 x 600 (2 por 1), JPG, PNG ou WebP até 5 MB, texto longe das bordas; até 6 no ar. Publique **pelo menos 2** (para o carrossel deslizar). Para campanha, crie primeiro a **Página de promoção** e ligue um banner a ela. Não anuncie desconto, prazo ou frete que o app não cumpra.

## 7. Pronto para abrir

### 7.1 Checklist

- [ ] G4 aprovado e autorização registrada (seção 0)
- [ ] `https://api.SEU-DOMINIO/health` ok; serviços no ar como na seção 2.5
- [ ] **Enviar uma foto:** numa loja de teste, um produto com foto; no admin, um banner. As duas imagens aparecem (prova o armazenamento)
- [ ] `.env` guardado fora do servidor
- [ ] Backup na nuvem **e** `test-restore` OK (anote a data)
- [ ] E-mail com código chega (Gmail e outro provedor, olhar o spam)
- [ ] Admin com segundo fator; modo de teste e teste fechado conferidos
- [ ] Parâmetros, cidades e tabela de frete
- [ ] Textos com seus dados e o aviso de teste
- [ ] Lojas aprovadas, com horário, entrega e produtos
- [ ] Convidados cadastrados
- [ ] 2 banners ou mais no ar
- [ ] Android e iPhone instalados em aparelho real
- [ ] Roteiro abaixo sem falha, **em dados móveis**, não só no Wi-Fi
- [ ] Canal de suporte avisado aos participantes e um monitor externo (UptimeRobot, grátis) em `https://api.SEU-DOMINIO/health`

### 7.2 Roteiro de 30 minutos

Precisa: um Android, um iPhone, um computador (admin e lojista) e uma loja de teste. Entre 9h e 20h. Antes, mude `cliente_ausente_espera_min` para **5**.

| Min | Faça | Tem que acontecer |
|---|---|---|
| 0 a 3 | Criar conta convidada no Android e confirmar o e-mail; tentar outra **não** convidada | A primeira recebe o código; a segunda é recusada |
| 3 a 7 | Início: categorias, arrastar o carrossel, tocar num banner, favoritar a loja | Categorias sem rolar para o lado; banner muda; abre o destino certo |
| 7 a 9 | Na loja, ligar "Receber novidades" e permitir notificações | Lojista vê só primeiro nome e bairro em **Novidades** |
| 9 a 14 | Endereço com localização; sacola; concluir | "Período de teste: nada será cobrado", sem cartão nem PIX; o painel da loja toca |
| 14 a 19 | **Fechar o app.** Loja aceita, avança até "saiu para entrega", confirma com o código do cliente | Push chega com o app fechado; tocar abre o pedido certo |
| 19 a 20 | Ver o pedido no painel da loja e no admin | "Comissão (simulada, não cobrada)" de 10%; o app do cliente não mostra comissão |
| 20 a 22 | Loja envia uma novidade | Push chega; tocar abre o aviso na loja |
| 22 a 29 | Pedido pelo iPhone; loja aceita, marca saída, espera 5 min e toca em **Cliente ausente**; no app, **Pedir revisão** | Cliente vê o registro e envia a revisão; aparece em **Alertas** do admin |
| 29 a 30 | Admin > **Usuários** > o cliente > "Pedidos de teste" > **Desbloquear cliente**, com motivo | A falta deixa de contar |

Depois **volte `cliente_ausente_espera_min` para 10**. Repita no outro aparelho o que só foi feito em um (instalação, push). O link do push abre o app; links de site `https://` não abrem o app nesta versão.

## 8. Se der errado

| Situação | O que fazer |
|---|---|
| Parar pedidos novos agora | Admin > **Modo manutenção** > Ligar |
| Uma loja com problema | Pausar a loja (painel do lojista) ou suspender em **Lojas** |
| Aviso impróprio ou loja enviando demais | **Notificações das lojas**: desligar o envio |
| Pessoa que não deveria usar | Remover em **Convidados do teste** |
| Alerta "Loja aprovada mudou o ponto no mapa" | Confirme o endereço com a loja; se estiver errado, corrija em **Lojas** (localização). O antes e depois está na auditoria |
| Cliente bloqueado por engano | **Clientes bloqueados** > Desbloquear |
| Encerrar o teste | Ligar manutenção, avisar os participantes, fazer backup e combinar com o time o que apagar ou anonimizar. Não cancele o servidor antes |
| Problema no app | Só se corrige com build nova (seção 5) e, se for grave, versão mínima (6.5) |
| Parar tudo | `sh infra/scripts/prod.sh stop api web` |

**Atualizar o servidor** (faça backup antes):

```bash
sh infra/scripts/prod.sh exec backup backup-all
```

```bash
git rev-parse --short HEAD
```

(Anote o resultado: é a versão para voltar.)

```bash
git pull
```

```bash
sh infra/scripts/prod.sh build
```

```bash
sh infra/scripts/prod.sh up -d
```

```bash
sh infra/scripts/prod.sh up -d --force-recreate nginx
```

(O último comando só é necessário quando a atualização mudou o nginx; rodar sempre não faz mal: o site pisca por poucos segundos.) Se o Compose avisar que a rede mudou, rode `sh infra/scripts/prod.sh down` (**sem** `-v`) e depois `up -d`.

**Voltar à versão anterior** `[HIPÓTESE: não ensaiado]`. Se a atualização mudou o banco, fale com o time antes; não rode scripts de reversão por conta própria.

```bash
git checkout CODIGO_ANOTADO
```

```bash
sh infra/scripts/prod.sh build
```

```bash
sh infra/scripts/prod.sh up -d
```

Para atualizar de novo depois, rode antes `git checkout main`.

**Contato:** você é o suporte dos participantes (WhatsApp e `SUPPORT_EMAIL`). Para o time, abra uma conversa no projeto com: o que fez, o que apareceu, horário e o log da API (comando da seção 2.5). Nunca envie o `.env`, senhas ou documentos de clientes.

## 9. Quem faz o quê

| Seu (dinheiro, conta ou decisão) | O time já deixou pronto |
|---|---|
| Contas e pagamentos da seção 1 | Compose de produção, nginx, HTTPS e sorteio de segredos |
| Servidor, DNS, `.env` e guarda das cópias | Backup cifrado diário, teste e restauração |
| Firebase, APNs, builds e envio às lojas | Perfis de build, ícones e telas do app |
| Convidar, aprovar lojas, banners, limites, frete | Modo sem pagamento, comissão simulada, teste fechado, antiabuso |
| Autorizar por escrito (seção 0) e dar suporte | Painéis do admin e do lojista para tudo acima |
| Revisão jurídica dos textos (ou aceitar o risco por escrito) | Minutas dos textos, sem revisão de advogado |

Limitações conhecidas: não há atualização do app sem nova build; o app não envia erros a um serviço de monitoramento (só a API, com `SENTRY_DSN`); o pagamento real nunca foi testado.
