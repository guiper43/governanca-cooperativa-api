package br.com.guilherme.governanca_cooperativa_api.config;

import com.fasterxml.jackson.core.StreamReadConstraints;
import com.fasterxml.jackson.databind.ObjectMapper;
import br.com.guilherme.governanca_cooperativa_api.exception.ApiErrorDto;
import br.com.guilherme.governanca_cooperativa_api.utils.CpfUtils;
import jakarta.annotation.PostConstruct;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.jackson.Jackson2ObjectMapperBuilderCustomizer;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.context.annotation.Conditional;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.core.type.AnnotatedTypeMetadata;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private static final int MIN_JWT_SECRET_BYTES = 32;

    private final String cpfPepper;

    public SecurityConfig(@Value("${security.cpf.pepper:}") String cpfPepper) {
        this.cpfPepper = cpfPepper;
    }

    @PostConstruct
    void initCpfPepper() {
        if (cpfPepper != null && !cpfPepper.isBlank()) {
            CpfUtils.configurePepper(cpfPepper);
        } else {
            CpfUtils.hashCpf("00000000000");
        }
    }

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            ObjectMapper objectMapper,
            RateLimitFilter rateLimitFilter) throws Exception {
        http
            .csrf(AbstractHttpConfigurer::disable)
            .cors(Customizer.withDefaults())
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .headers(headers -> headers
                .frameOptions(frame -> frame.deny())
                .contentTypeOptions(Customizer.withDefaults())
                .httpStrictTransportSecurity(hsts -> hsts
                    .includeSubDomains(true)
                    .maxAgeInSeconds(31536000)))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
                .requestMatchers("/docs/**", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/v1/pautas").hasRole("ADMIN")
                .requestMatchers(HttpMethod.POST, "/v1/pautas/*/sessoes").hasRole("ADMIN")
                .requestMatchers(HttpMethod.GET, "/mobile/v1/pautas/nova").hasRole("ADMIN")
                .requestMatchers(HttpMethod.GET, "/mobile/v1/pautas/*/sessoes/nova").hasRole("ADMIN")
                .requestMatchers(HttpMethod.POST, "/v1/pautas/*/votos").hasRole("COOPERADO")
                .requestMatchers(HttpMethod.GET, "/v1/pautas/**", "/mobile/v1/pautas/*/votos/selecao").hasAnyRole("ADMIN", "COOPERADO")
                .anyRequest().authenticated())
            .oauth2ResourceServer(oauth2 -> oauth2
                .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter()))
                .authenticationEntryPoint((request, response, authException) -> {
                    response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                    var error = new ApiErrorDto("NAO_AUTENTICADO", "Token de autenticação ausente ou inválido", request.getRequestURI());
                    response.getWriter().write(objectMapper.writeValueAsString(error));
                }))
            .exceptionHandling(ex -> ex
                .accessDeniedHandler((request, response, accessDeniedException) -> {
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                    var error = new ApiErrorDto("ACESSO_NEGADO", "Permissão insuficiente para acessar este recurso", request.getRequestURI());
                    response.getWriter().write(objectMapper.writeValueAsString(error));
                }))
            .addFilterAfter(rateLimitFilter, org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public FilterRegistrationBean<RateLimitFilter> rateLimitFilterRegistration(RateLimitFilter filter) {
        FilterRegistrationBean<RateLimitFilter> registration = new FilterRegistrationBean<>(filter);
        registration.setEnabled(false);
        return registration;
    }

    @Bean
    public Jackson2ObjectMapperBuilderCustomizer jsonStreamReadConstraintsCustomizer() {
        return builder -> builder.postConfigurer(objectMapper -> objectMapper.getFactory()
                .setStreamReadConstraints(StreamReadConstraints.builder()
                        .maxStringLength(4096)
                        .maxDocumentLength(65536)
                        .maxNestingDepth(32)
                        .maxNumberLength(100)
                        .build()));
    }

    @Bean
    public Converter<Jwt, AbstractAuthenticationToken> jwtAuthenticationConverter() {
        JwtGrantedAuthoritiesConverter scopeConverter = new JwtGrantedAuthoritiesConverter();
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            Collection<GrantedAuthority> authorities = new ArrayList<>(scopeConverter.convert(jwt));

            List<String> roles = jwt.getClaimAsStringList("roles");
            if (roles != null) {
                roles.forEach(role -> authorities.add(new SimpleGrantedAuthority(
                        role.startsWith("ROLE_") ? role : "ROLE_" + role.toUpperCase())));
            }

            Map<String, Object> realmAccess = jwt.getClaimAsMap("realm_access");
            if (realmAccess != null && realmAccess.get("roles") instanceof Collection<?> realmRoles) {
                for (Object roleObj : realmRoles) {
                    String role = roleObj.toString();
                    authorities.add(new SimpleGrantedAuthority(
                            role.startsWith("ROLE_") ? role : "ROLE_" + role.toUpperCase()));
                }
            }

            return authorities;
        });
        return converter;
    }

    @Bean
    @ConditionalOnMissingBean(JwtDecoder.class)
    @Conditional(LocalSymmetricJwtDecoderCondition.class)
    public JwtDecoder fallbackJwtDecoder(
            @Value("${security.jwt.secret:}") String secret) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException(
                    "A propriedade security.jwt.secret (JWT_SECRET) deve ser configurada quando issuer-uri e jwk-set-uri nao estiverem definidos");
        }
        byte[] secretBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (secretBytes.length < MIN_JWT_SECRET_BYTES) {
            throw new IllegalStateException(
                    "A propriedade security.jwt.secret (JWT_SECRET) deve possuir pelo menos "
                            + MIN_JWT_SECRET_BYTES + " bytes para HS256");
        }
        SecretKey key = new SecretKeySpec(secretBytes, "HmacSHA256");
        return NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @Value("${security.cors.allowed-origins:http://localhost:3000,http://localhost:8080}") List<String> allowedOrigins) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(allowedOrigins);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept"));
        configuration.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    static class LocalSymmetricJwtDecoderCondition implements Condition {
        @Override
        public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
            String issuerUri = context.getEnvironment()
                    .getProperty("spring.security.oauth2.resourceserver.jwt.issuer-uri");
            String jwkSetUri = context.getEnvironment()
                    .getProperty("spring.security.oauth2.resourceserver.jwt.jwk-set-uri");
            return (issuerUri == null || issuerUri.isBlank())
                    && (jwkSetUri == null || jwkSetUri.isBlank());
        }
    }
}
