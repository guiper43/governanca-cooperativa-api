# Diretrizes de Engenharia e Verificação (AGENTS.md)

Estas regras são carregadas automaticamente em todas as sessões neste repositório e devem ser verificadas antes de concluir alterações de código, refatorações ou revisões de segurança/concorrência.

## 1. Coordenação entre Locks em Memória e Transações Spring (`@Transactional`)

- **Nunca confunda o fim do método com o fim da transação:** Em métodos anotados com `@Transactional`, o `flush` do JPA e o `doCommit` / `doRollback` no `PlatformTransactionManager` são executados pelo `TransactionInterceptor` (proxy AOP externo) **depois** que o bloco `try/finally` do método já retornou.
- **Liberação somente em `afterCompletion`:** Sempre que um `Lock` (ou outro mecanismo de sincronização em memória) for usado para impedir leituras concorrentes de estado intermediário ou garantir ordem com o commit do banco (ex.: sob `READ COMMITTED`), **não** libere o lock diretamente no `finally` quando houver transação ativa.
  - Verifique `TransactionSynchronizationManager.isSynchronizationActive()`.
  - Quando verdadeiro, registre `TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() { @Override public void afterCompletion(int status) { lock.unlock(); } })`.
  - Utilize o `finally` para liberar o lock **apenas** quando a sincronização transacional não tiver sido registrada (`!unlockAfterCompletion`).
- **Cenários obrigatórios de verificação:**
  1. O lock permanece retido **durante** `doCommit` e só é liberado após sua conclusão.
  2. O lock permanece retido **durante** `doRollback` (quando uma exceção ocorre antes ou durante a persistência) e é liberado após o rollback.
  3. O lock é liberado mesmo quando `doCommit` lança exceção (`TransactionSystemException`).
  4. Se o método participar de uma transação externa já aberta (`PROPAGATION_REQUIRED`), o lock permanece retido até a conclusão da transação externa.

## 2. Testes de Concorrência e Proxies AOP

- **Não valide garantias transacionais apenas com `@InjectMocks` direto:** Instanciar um `@Service` diretamente sem proxy AOP ignora o `TransactionInterceptor` e faz com que chamadas `repository.save(...)` pareçam coincidir com o commit.
- **Inspeção no ciclo real do `PlatformTransactionManager`:** Quando não houver banco real disponível no ambiente, envolva o serviço alvo em um `ProxyFactory` configurado com `TransactionInterceptor` + `AnnotationTransactionAttributeSource` e um `AbstractPlatformTransactionManager` instrumentado (como em `VotoServiceTransactionLockTest`), verificando as invariantes de bloqueio **dentro** de `doCommit` e `doRollback`.

## 3. Precedência de Autoconfiguração e Filtros no Spring Boot

- **`@ConditionalOnMissingBean` em `@Configuration` da aplicação:** Beans definidos em classes `@Configuration` do projeto são registrados **antes** das classes de `AutoConfiguration` do Spring Boot. Um `@Bean` com `@ConditionalOnMissingBean` em `@Configuration` da aplicação impedirá que a autoconfiguração nativa (ex.: `OAuth2ResourceServerJwtConfiguration` para `issuer-uri`/`jwk-set-uri`) crie o bean padrão. Adicione sempre uma `@Conditional` verificando a ausência das propriedades da autoconfiguração antes de registrar um bean de fallback local.
- **Filtros de Segurança (`OncePerRequestFilter`):** Se um filtro adicionado à `SecurityFilterChain` via `http.addFilterAfter(...)` ou `addFilterBefore(...)` também for um bean `@Component`, declare um `FilterRegistrationBean<T>` com `setEnabled(false)` para evitar registro duplicado no container Servlet fora da cadeia do Spring Security.
- **Tratamento Global de Exceções (`@RestControllerAdvice`):** Quando houver `@ExceptionHandler(Exception.class)` genérico retornando `500`, mapeie explicitamente as exceções de requisição inválida do Spring MVC (`HttpMessageNotReadableException`, `MethodArgumentTypeMismatchException`, `HttpMediaTypeNotSupportedException`, `HttpRequestMethodNotSupportedException`, `NoResourceFoundException`, `AccessDeniedException`) para seus respectivos status `4xx`.

## 4. Rigor de Proveniência em Diagnósticos e Testes

- Diferencie sempre: (a) leitura estática de código, (b) teste unitário com mocks sem proxy/contexto, (c) teste de slice (`@WebMvcTest`), e (d) execução real com proxy transacional, container Servlet ou banco de dados.
- Nunca atribua garantia de isolamento transacional ou de infraestrutura a um teste cujas dependências críticas estejam mockadas sem o interceptor correspondente.
