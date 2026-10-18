# Frontend · Governança Cooperativa

MVP React, TypeScript strict, Vite e React Router. Usa somente os cinco endpoints
REST `/v1/pautas`; não consome `/mobile/v1`, não inventa listagem ou recuperação de protocolo.
O backend e seu build Maven são independentes desta pasta.

## Instalação e comandos

Use Node.js 24 (mínimo do projeto: 22.12) e **pnpm 11.25.0**. Não misture gerenciadores.
O `pnpm-lock.yaml` deve acompanhar as alterações de dependências.

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm dev:mock   # http://localhost:3000 — dados fictícios, sem backend
pnpm dev       # modo real, requer configuração
pnpm typecheck
pnpm test
pnpm build
pnpm preview   # artefato de produção, não é uma demonstração mock
```

A porta 3000 é estrita: se estiver ocupada, encerre o processo que a utiliza. O servidor
não muda silenciosamente de porta. Não há repositório Git separado em `frontend/`.
O MSW já possui seu worker em `public/`; para atualizá-lo após atualizar a dependência:
`pnpm exec msw init public --save`.

O pnpm executa somente o postinstall necessário do esbuild. O postinstall do MSW não
é necessário; as decisões ficam em `pnpm-workspace.yaml` usando `allowBuilds`.
Referência: [configuração de builds do pnpm](https://pnpm.io/settings#allowbuilds).

## Demonstração explícita

`pnpm dev:mock` carrega `.env.mock`. Selecione Administrador, Cooperado ou ambos.
O aviso permanente identifica os dados simulados. Na página inicial há três exemplos:

| UUID | Estado inicial |
| --- | --- |
| `11111111-1111-1111-1111-111111111111` | Em andamento por 60 minutos |
| `22222222-2222-2222-2222-222222222222` | Sem sessão; permite testar abertura |
| `33333333-3333-3333-3333-333333333333` | Encerrada, empate com zero votos |

Crie também uma pauta, abra sessão, revise e registre um voto. Os dados do servidor
simulado vivem em memória e são reiniciados ao recarregar. Os três perfis usam uma
identidade fictícia de demonstração, não credenciais válidas. O MSW simula autorização,
conflito, elegibilidade básica, duração e resultados; não representa validação externa real.
Falha de rede real nunca ativa mocks. O build de produção não inclui o worker público
nem inicializa MSW. Produção com modo mock exibe erro de configuração.

## API real e variáveis públicas

Copie `.env.example` para `.env.local` e reinicie o Vite após alterar variáveis.
Todas as variáveis `VITE_` são públicas: **não inclua segredos, CPF ou tokens nesses arquivos**.

| Variável | Finalidade |
| --- | --- |
| `VITE_API_URL` | Base sem `/v1`, por exemplo `http://localhost:8080`; HTTPS em produção |
| `VITE_AUTH_MODE` | `real` (padrão bloqueado até configurar), `token`, `oidc` ou `mock` |
| `VITE_ALLOW_DEV_TOKEN` | `true` habilita entrada manual somente em desenvolvimento e modo `token` |
| `VITE_OIDC_AUTHORITY` | URL pública do issuer, HTTPS em produção |
| `VITE_OIDC_CLIENT_ID` | Client ID público da SPA |
| `VITE_OIDC_SCOPE` | Scopes separados por espaço, incluindo `openid`; acrescente o scope da API se necessário |
| `VITE_OIDC_REDIRECT_URI` | URL desta aplicação terminada em `/auth/callback`, registrada no IdP |
| `VITE_OIDC_IDENTITY_COMPATIBLE` | `true` somente após confirmar access token, subject, papéis e API compatíveis |

Para teste real de desenvolvimento, defina `VITE_AUTH_MODE=token` e
`VITE_ALLOW_DEV_TOKEN=true`. Informe um token fornecido por uma fonte autorizada na
interface. Ele fica somente em memória e o campo é limpo ao enviar. Recarregar ou sair
apaga a sessão. A SPA não assina nem emite JWTs. O token não deve ser passado por URL.

OIDC usa `oidc-client-ts`, Authorization Code + PKCE e janela pop-up. Tanto `userStore`
quanto `stateStore` usam `InMemoryWebStorage`: não há persistência de token, identidade
ou estado de protocolo em localStorage/sessionStorage. Permita pop-ups para este site;
o callback informa a janela de origem e limpa a query. Não há renovação silenciosa.
A expiração exige nova autenticação. Sair limpa a sessão local, sem afirmar encerrar a
sessão global do IdP. A configuração deve permitir CORS nos endpoints OIDC usados pela SPA.
Referência: [configuração do oidc-client-ts](https://authts.github.io/oidc-client-ts/interfaces/UserManagerSettings.html).

O token usado pela API precisa ser um **access token JWT** compatível com o Resource Server,
com papéis em `roles` ou `realm_access.roles`. A leitura dessas claims só orienta a interface;
a autorização continua no backend. A votação exige que `sub` seja exatamente o CPF com
11 dígitos. Um subject opaco do IdP bloqueia o formulário de voto e não pode ser substituído
por um CPF digitado. Não se presume que o IdP permita modificar `sub`.

Não foi provisionado IdP nem alterada a segurança do backend. A integração real exige
API disponível, issuer/chaves/audiência compatíveis, client público registrado, configuração
de CORS e tokens válidos. O modo padrão, sem essas informações, explica a configuração
pendente sem inventar identidade ou autenticação.

## Contratos revalidados no código

Inspeção inicial: branch `refactor/refinamento-arquitetural`, commit `94a0302`.
Foram lidos controllers REST, DTOs, `SecurityConfig`, `ApiErrorDto`, tratamento de erros,
`SessaoService` e `ResultadoService`; isso é inspeção estática, não teste da API em execução.

| Operação | Papel | Contrato |
| --- | --- | --- |
| POST `/v1/pautas` | ADMIN | descrição obrigatória, até 500; retorna 201 com id e descrição |
| GET `/v1/pautas/{id}` | ADMIN/COOPERADO | pauta por UUID |
| POST `/v1/pautas/{id}/sessoes` | ADMIN | duração opcional; interface aceita inteiro 1–10080; padrão 1; retorna datas |
| POST `/v1/pautas/{id}/votos` | COOPERADO | subject como associadoId e escolha SIM/NAO; retorna protocolo, pautaId e REGISTRADO |
| GET `/v1/pautas/{id}/resultado` | ADMIN/COOPERADO | em andamento: totais nulos; encerrada: inteiros não negativos |

`ApiErrorDto` possui `codigo`, `mensagem`, `timestamp`, `path`. O frontend mapeia HTTP/código
e usa textos próprios, sem comparar mensagens nem expor payload bruto. Respostas vazias,
HTML, malformadas e contratos inconsistentes são tratados. Um 404 com `NOT_FOUND` no
resultado, depois da pauta confirmada, representa ausência de sessão no serviço atual.
Um 404 inesperado/sem código não é interpretado como prova de ausência de sessão.

CORS atual permite `http://localhost:3000`. Use esse endereço em desenvolvimento.
Para outra origem, o operador precisará configurar `CORS_ALLOWED_ORIGINS` no backend.
O backend atual não expõe `Retry-After` pelo CORS. O cliente respeita delta-seconds e
HTTP-date quando legíveis, bloqueia requisições durante esse intervalo e não faz retry
automático. Se ausente/ilegível, aplica pausa local aproximada de 30 segundos com mensagem
genérica; isso não promete liberação no servidor. Para ler o cabeçalho entre origens, o
servidor/proxy precisa expô-lo via `Access-Control-Expose-Headers`; não foi alterado aqui.

## Estado, privacidade e limites

- Pauta é carregada antes do resultado. Datas sem offset preservam seus componentes
  nominais e são rotuladas como horário do servidor; não recebem `Z` nem conversão de fuso.
- As datas de abertura vivem no componente; após recarga a interface explica sua
  indisponibilidade. Não há histórico nem persistência de metadados de sessão.
- Não há contador para decidir fechamento no browser. A API decide se aceita cada voto.
- Revisão explícita antes de POST. Um guard síncrono impede duplo envio. Nenhum POST tem
  repetição automática. Depois de sucesso, a escolha é removida e o comprovante não a reproduz.
- Timeout, desconexão, HTTP 5xx ou sucesso com corpo inesperado após voto resultam em
  `ENVIO_INCERTO`. Não há protocolo inventado ou botão de reenvio. Retornar à pauta mantém
  o bloqueio na sessão local; consultar resultado não confirma participação.
- Esse bloqueio é apenas em memória. Recarregar ou sair o apaga, por isso não faça isso
  como tentativa de reenvio. Duplicidade e elegibilidade continuam sob autoridade do backend.
- O protocolo é exibido no fluxo de conclusão, com cópia e alternativa manual. Ao sair da
  página ele não é recuperado. Troca de identidade descarta comprovante e estado anterior.
- Não há logs/telemetria próprios ou escrita de CPF, token, escolha ou payload em storage/URL.
  O envio necessário à API contém CPF e escolha; não se promete anonimato absoluto.
- 401 invalida a sessão local uma vez; 403 não encerra a sessão. Erros 409/422 não presumem
  duplicidade ou outro motivo quando não há um código específico comprovando a causa.

## Verificação e acessibilidade

`pnpm typecheck`, `pnpm test` e `pnpm build` são verificações deste frontend. Os testes usam
Vitest, Testing Library, user-event e MSW explícito. Cobrem contratos, permissões combinadas,
fluxos de pauta/sessão/voto, revisão/cancelamento, duplo envio, resultados, erros HTTP/rede,
incerteza, isolamento por identidade, ausência de storage e axe.

O axe em JSDOM não valida layout/contraste: a regra color-contrast é desabilitada nesse
ambiente. Verificações no navegador e inspeção visual complementam os testes; não substituem
NVDA, outros leitores ou integração real com API/IdP. Consulte `VALIDACAO.md` para o resultado
das execuções deste trabalho.

Roteiro manual com NVDA (não declarar aprovado sem executar):

1. Com NVDA ativo, use Tab para o skip link e siga ao conteúdo. Confira título, landmarks
   e mudança de foco ao navegar por UUID.
2. Preencha descrição/duração inválidas; confira label, instrução e anúncio do erro.
3. Entre como cooperado, use Tab e setas/espaço nos radios. Revise: o foco deve ir ao
   título da confirmação; cancelar deve retornar a “Revisar voto”.
4. Confirme: aguarde anúncio de envio e foco no resultado. Confira protocolo sem escolha,
   cópia bem-sucedida e alternativa manual quando a área de transferência for bloqueada.
5. Simule falha via testes/devtools: confira envio incerto sem reenvio e a explicação de que
   o resultado não comprova participação. Atualização manual não deve mover o foco.
6. Valide em largura 320 CSS px e zoom 200%/400%, sem perda de controles nem rolagem
   horizontal; confira foco visível e contraste. Repita com perfis ADMIN e ambos.

## Hospedagem

Hospede apenas `dist/`, com fallback das rotas da SPA para `index.html` (inclusive
`/pautas/:pautaId`, `/pautas/nova` e `/auth/callback`). Exemplo Nginx:

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

Não aplique esse fallback ao caminho da API caso compartilhem o mesmo proxy. Configure
HTTPS, origens permitidas e redirects no IdP antes de produção. Variáveis Vite são aplicadas
no build, não em runtime. Não foi feita publicação nem provisionamento.
