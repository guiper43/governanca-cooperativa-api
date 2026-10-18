# Registro de validação — 18/10/2026

## Escopo e proveniência

- Base inspecionada: `refactor/refinamento-arquitetural`, `94a0302`.
- Alterações desta implementação: `frontend/`, integração no README e regras de ignore.
- A inspeção de controllers, DTOs e segurança confirmou os contratos necessários. Não
  equivale a executar a API. Nenhum teste anterior do backend foi reaproveitado como evidência.
- Não foram alterados Java, `pom.xml`, banco, migrations ou contratos. Não houve commit,
  push, publicação, criação de repositório adicional ou provisionamento.

## Comandos executados

Com Node.js 24.19.0 e pnpm 11.25.0, dentro de `frontend/`:

| Comando | Resultado |
| --- | --- |
| `pnpm install` | Concluído; `pnpm-lock.yaml` gerado |
| `pnpm exec msw init public --save` | Worker local gerado |
| `pnpm typecheck` | Aprovado, TypeScript strict |
| `pnpm test` | **38 testes aprovados**, três arquivos, sem falhas na execução final |
| `pnpm build` | Typecheck e bundle de produção aprovados |
| `pnpm dev:mock` | Demonstração iniciada na porta 3000 com strictPort |

A instalação inicial e o Vitest encontraram restrições do sandbox de Windows (symlink e
rename de temporários); foram repetidos fora dele com autorização. Foram corrigidos imports
dos testes e uma interação de entrada de UUID passou a usar colagem. A execução final é
a evidência acima, não as tentativas intermediárias.

## Cobertura automatizada

- UUID sem restrição de versão, navegação, foco em rota, papéis combinados e acesso
  direto à rota de administração com cooperado.
- Criação da pauta, abertura padrão da sessão, duração inválida e conflito abrangente.
- Seleção por teclado, revisão, cancelamento com retorno do foco, prevenção de envio duplo,
  comprovante sem escolha, cópia e alternativa manual.
- Falha de rede, 5xx e resposta inesperada após voto: envio incerto sem retry, mantido
  quando o usuário retorna à pauta durante a mesma sessão local.
- Resultado em andamento com totais nulos e encerrado com zeros; resultado só consultado
  depois de encontrar a pauta; 404 inesperado não prova ausência de sessão.
- HTTP 401/403/404/409/422/429/503, timeout, corpo vazio/HTML/contrato inesperado,
  Retry-After numérico e HTTP-date, cooldown sem retry automático.
- Invalidação única em 401, preservação da sessão em 403, descarte de comprovante na troca
  de perfil, ausência de gravação em Storage, bloqueio de subject incompatível.
- Modos explícitos, produção sem mocks/token manual, OIDC com PKCE e stores em memória.
- Axe sem violações nos estados de consulta e revisão testados em JSDOM. A regra de
  contraste foi excluída ali porque não há renderização/canvas completo.

Esses testes usam MSW e dados fictícios. Não comprovam integração com banco, elegibilidade
externa, verificação criptográfica do JWT ou login em um IdP real.

## Navegador

Verificações executadas no navegador integrado, com o Vite em modo mock:

- Seleção de ambos os papéis e presença dos controles de administração e participação.
- Consulta da pauta em andamento; totais ocultos.
- Revisão do voto, foco inicial no título e cancelamento devolvendo foco ao acionador.
- Atualização manual do resultado preservando o foco no botão. O navegador revelou perda
  de foco com disabled; o controle passou a usar aria-disabled com bloqueio explícito da ação,
  e a correção foi verificada no navegador e em teste de regressão.
- Envio de voto fictício e comprovante com protocolo, pauta e status, sem a escolha.
- Criação de nova pauta, anúncio de sucesso e abertura de sessão com duração padrão.
- Datas nominais exibidas com rótulo de horário informado pelo servidor.
- Reflow a 320 px: largura do conteúdo igual à largura útil do viewport (305 px,
  descontada a barra vertical), sem rolagem horizontal no fluxo verificado.
- Inspeção visual da página inicial e da pauta. Viewport temporário restaurado ao final.

Contrastes calculados a partir das cores CSS, como verificação complementar: texto principal
10,72:1; instruções 5,57:1; placeholder 4,94:1; botão principal 9,69:1; foco 5,28:1;
bordas de campos/botões secundários 3,45:1 sobre branco. Isso não é uma auditoria completa
de todos os estados ou substituto da avaliação humana.

## Pendências reais

- Executar os fluxos contra uma API disponível com token autorizado.
- Confirmar client OIDC público, issuer, scopes/audiência, redirects, CORS e access token
  compatível. O contrato de votação atual requer CPF no subject; um IdP com subject opaco
  não pode ser considerado compatível sem decisão de integração fora deste escopo.
- Caso desejado, expor Retry-After por CORS no servidor/proxy. A UI atual suporta ausência.
- Executar o roteiro de NVDA e zoom 200%/400% do README. NVDA não foi executado e a
  verificação de largura 320 px não é apresentada como teste de todas as combinações de zoom.
- Configurar fallback de rotas e HTTPS na hospedagem quando houver autorização para publicar.
