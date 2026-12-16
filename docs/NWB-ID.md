# Entrada pelo NWB ID (Keycloak) + NWB Acessos

Implementado em 17/09/2026, no mesmo modelo do NCEdu e do NC TECH.

## As três peças

| Peça | Papel | Onde |
|---|---|---|
| **NWB ID** | o crachá: e-mail e senha únicos de toda a equipe (Keycloak 26, realm `nwb-equipe`) | `https://nwbid.igrejanovoscomecos.com.br` — VPS 6 (`50.6.175.233`), container `nwb-id-keycloak` em `/home/nc-projects/nwb-id` |
| **NWB Acessos** | a portaria: quem pode abrir cada sistema (claim `sistemas`) e quem administra cada sistema | `https://acessos.igrejanovoscomecos.com.br` — mesma VPS |
| **NWB Asset** | a sala: o que cada pessoa faz aqui dentro (perfil e permissões locais) | esta aplicação |

## Como o login funciona

1. Tela `/login` → botão **Entrar com NWB ID**. O navegador inicia *authorization code + PKCE (S256)* no Keycloak com o cliente público `nwb-asset`, `scope=openid nwb-perfil`, `redirect_uri=<origem>/login`.
2. O Keycloak devolve `?code=`; o navegador troca por tokens no próprio Keycloak (cliente público, sem segredo) e guarda o `id_token` em `sessionStorage` (só para o logout).
3. O `access_token` vai para `POST /api/auth/nwbid` (Next) → `POST /api/v1/auth/nwbid` (Laravel), que:
   - valida assinatura (JWKS do realm, cache 10 min), `iss`, `exp` e destinatário (`azp`/`aud` em `NWBID_CLIENTES_ACEITOS`);
   - lê `sub`, nome (`nome_exibicao` › `name` › `given_name + family_name` › `preferred_username`), `email`, `sistemas`, `campus`, `nwb_cadastro_id`;
   - **entra quem tem `nwb-asset` na claim `sistemas` OU quem administra o `nwb-asset` no NWB Acessos** (consulta `GET /servico/administradores` com a conta de serviço `nwb-asset-api`, cache 60 s; Acessos fora do ar = não administra, nunca abre mais);
   - localiza a conta local por `usuarios.nwb_sub` ou, na primeira entrada, pelo e-mail (e grava o `nwb_sub`);
   - **sem conta local, cria a conta com os dados do NWB ID** (nome, e-mail, `sub`), na empresa `NWBID_EMPRESA_PADRAO_ID`, sem senha utilizável: quem só foi liberado no Acessos nasce com `NWBID_PERFIL_PADRAO` (padrão `AUDITOR`, leitura) e quem **administra** o sistema no Acessos nasce com `NWBID_PERFIL_ADMIN` (padrão `SUPER_ADMIN`). O perfil é ajustável depois em Administração › Usuários — a identidade vem do NWB ID, o papel é decisão do NWB Asset;
   - o nome da pessoa é sincronizado do NWB ID a cada entrada;
   - emite o token Sanctum de sempre. Termo de uso, cookies e o restante do sistema não sabem por onde a pessoa entrou.
4. **Sair** limpa os cookies e volta a `/login?saiu=1`; a tela encerra também a sessão no Keycloak (`end_session` com `id_token_hint` e `post_logout_redirect_uri=<origem>/login`).

Configuração pública vem de `GET /api/v1/auth/nwbid/config` em tempo de execução — trocar o `.env` do backend basta, sem rebuild do frontend.

## Variáveis (backend, via `.env` da raiz e docker-compose)

```
NWBID_ISSUER=https://nwbid.igrejanovoscomecos.com.br/realms/nwb-equipe
NWBID_CLIENTE=nwb-asset                    # cliente público do login
NWBID_CLIENTES_ACEITOS=nwb-asset           # azp/aud aceitos no token
NWBID_SISTEMA=nwb-asset                    # código no catálogo do Acessos
NWBID_EMPRESA_PADRAO_ID=1                  # empresa onde nascem as contas vindas do NWB ID
NWBID_PERFIL_PADRAO=AUDITOR                # perfil de quem o Acessos liberou
NWBID_PERFIL_ADMIN=SUPER_ADMIN             # perfil de quem administra o sistema no Acessos
NWBID_ACESSOS_API_URL=https://acessos.igrejanovoscomecos.com.br
NWBID_ACESSOS_CLIENT_ID=nwb-asset-api      # conta de serviço (confidencial)
NWBID_ACESSOS_CLIENT_SECRET=<segredo>
AUTH_LOGIN_SENHA=false                     # padrão; true reabre e-mail/senha como alternativa
```

Com `NWBID_ISSUER` vazio (desenvolvimento) o botão não aparece e o login por senha continua aceito, para o ambiente nunca ficar sem porta de entrada. Com o NWB ID configurado, **o acesso é único pelo NWB ID** — `AUTH_LOGIN_SENHA=true` seria preciso para reabrir a senha.

## Executado em 17/09/2026

| Onde | O que |
|---|---|
| Keycloak (`nwb-id-keycloak`, realm `nwb-equipe`) | clientes **`nwb-asset`** (público, PKCE S256, redirect/post-logout para produção e `localhost:5001`, escopo `nwb-perfil`) e **`nwb-asset-api`** (confidencial, service account, escopo `nwb-perfil`). Segredo guardado em `/root/nwb-asset/nwb-asset-api.env` (600) na VPS 6 |
| NWB Acessos | sistema `nwb-asset` no catálogo (`api/src/infra/semear.ts` + `npm run semear`, backup `.bak-20260917-220811`); administração herdada por Gutto e Jhonata Jackson; `nwb-asset-api:nwb-asset` no mapa `SERVICOS` (`/root/nwb-acessos/api.env`, backup idem); container recriado, `/saude` ok |
| VPS Premium | `NWBID_*` no `.env` (backup `.env.bak-*-antes-nwbid`), `NWBID_EMPRESA_ADMIN_ID=1`, `AUTH_LOGIN_SENHA=false` (acesso único pelo NWB ID, decisão de 17/09/2026); `docker-compose.vps.yml` com `dns: 9.9.9.9` (o host marca as respostas DNS de 8.8.8.8/1.1.1.1 como NOTRACK e os containers não resolviam nomes) |
| Verificado | backend alcança JWKS do realm e `GET /servico/administradores` (2 administradores); o botão **Entrar com NWB ID** em produção chega à tela de login do Keycloak com PKCE |


## Como foi feito (referência para o próximo sistema)

Feito por quem tem acesso ao Keycloak (admin do realm `nwb-equipe`) e ao código do Acessos. Referência: cadastro do `nc-tech` em 11/09/2026 (`/opt/nc-tech/docs/RUNBOOK_DEPLOY_NC_TECH.md`).

### 1. Cliente público do login — `nwb-asset`

```
clientId                nwb-asset
Client authentication   OFF (publicClient=true)  ← PKCE, sem segredo
Standard flow           ON · Direct access grants OFF · Service accounts OFF
PKCE method             S256
Valid redirect URIs     https://nwbasset.igrejanovoscomecos.com.br/login
                        http://localhost:5001/login        (desenvolvimento)
Valid post logout URIs  https://nwbasset.igrejanovoscomecos.com.br/*
                        http://localhost:5001/*
Web origins             https://nwbasset.igrejanovoscomecos.com.br
                        http://localhost:5001
Client scopes           openid, nwb-perfil (o mesmo do nc-edu — traz sistemas, campus, nwb_cadastro_id, nome_exibicao)
```

Com `kcadm` (dentro do container `nwb-id-keycloak`):

```bash
kcadm.sh create clients -r nwb-equipe \
  -s clientId=nwb-asset -s publicClient=true -s standardFlowEnabled=true \
  -s directAccessGrantsEnabled=false -s serviceAccountsEnabled=false \
  -s 'redirectUris=["https://nwbasset.igrejanovoscomecos.com.br/login","http://localhost:5001/login"]' \
  -s 'webOrigins=["https://nwbasset.igrejanovoscomecos.com.br","http://localhost:5001"]' \
  -s 'attributes={"pkce.code.challenge.method":"S256","post.logout.redirect.uris":"https://nwbasset.igrejanovoscomecos.com.br/*##http://localhost:5001/*"}'
# depois: adicionar o client scope "nwb-perfil" como default scope do cliente (igual ao nc-edu)
```

> Confira o post-logout no banco do Keycloak, não no `kcadm get --fields attributes` (ele devolve `{}` mesmo quando existe — lição do NC TECH).

### 2. Conta de serviço — `nwb-asset-api`

```
clientId                nwb-asset-api
Client authentication   ON (confidencial) → gerar e guardar o Client secret
Service accounts        ON · Standard flow OFF · Direct access grants OFF
```

O segredo vai para `NWBID_ACESSOS_CLIENT_SECRET` no `.env` da VPS Premium.

### 3. NWB Acessos

- Acrescentar o sistema **`nwb-asset`** ("NWB Asset") ao catálogo e a linha correspondente no mapa `SERVICOS` (o Acessos reconhece o sistema pelo `azp=nwb-asset-api` da conta de serviço).
- Aba **Sistemas › NWB Asset › Ver quem abre › Promover** os responsáveis (administradores) do NWB Asset.
- Conceder acesso (`sistemas` passa a incluir `nwb-asset`) às pessoas que vão usar.

### 4. Ligar na VPS Premium

```bash
cd /opt/nwbasset && nano .env        # preencher as variáveis NWBID_* e AUTH_LOGIN_SENHA=false
docker compose -f docker-compose.yml -f docker-compose.vps.yml up -d backend
curl -s https://nwbasset.igrejanovoscomecos.com.br/api/v1/auth/nwbid/config   # "habilitado": true
```

Sem rebuild do frontend: ele lê a configuração do backend.

## Contas locais × contas do NWB ID

**Não existe cadastro manual obrigatório: a conta vem do NWB ID.** (Mudança de 07/10/2026 — antes só administradores eram provisionados.)

- Quem o NWB Acessos liberou entra na primeira tentativa e **a conta nasce automaticamente** com os dados do NWB ID, na empresa padrão, com perfil `AUDITOR` (leitura). O administrador ajusta o perfil em Administração › Usuários.
- Quem **administra** o NWB Asset no Acessos nasce como `SUPER_ADMIN`.
- Um usuário já cadastrado em **Administração › Usuários** com o mesmo e-mail do NWB ID é vinculado na primeira entrada (`nwb_sub` gravado, `auth_origem=NWB`) e **mantém o perfil que já tinha** — cadastrar antes continua sendo a forma de a pessoa entrar já com o papel certo.
- Tirar o acesso é no **NWB Acessos** (revogar a concessão) e/ou desativando o usuário aqui.
- Toda criação automática fica na auditoria com a origem (`NWB_ACESSOS_CONCESSAO` ou `NWB_ACESSOS_ADMINISTRADOR`).
- Próximo passo natural (como no NC TECH): tela **Dar acesso** dentro do NWB Asset, buscando no cadastro do NWB System e concedendo o acesso pelo Acessos em nome de quem clicou.

## Portal NWB System (16/12/2026)

O cartão e a liberação ficam no portal (`nwbsystemhub`, repositório `nc-novoscomecos/nwb-system-new`). O NWB Asset oferece:

| Endereço | Para quê |
|---|---|
| `/entrar` | cartão do portal: segue direto para o NWB ID, sem o botão do meio |
| `/acessos?pessoa=<sub>` | "Definir função no NWB Asset": abre a pessoa em Usuários; sobrevive ao login e à escolha da empresa (cookie de 10 min só com o UUID) |
| `GET/POST /api/v1/usuarios/liberados` | liberados no Acessos e o perfil de cada um por empresa; só super admin |

O perfil `SUPER_ADMIN` não é dado por essa tela: ele vem de administrar o `nwb-asset` no portal. Quem já usa uma empresa ganha outra sem perder a primeira.

## Testes

`backend/tests/Feature/NwbIdLoginTest.php` — Keycloak simulado com par RSA gerado no teste e JWKS por `Http::fake`: token válido vincula pelo e-mail; sem o sistema na claim → 403; token de outro cliente → 401; liberado sem cadastro → orientação; administrador no Acessos é provisionado; login por senha pode ser desligado.
