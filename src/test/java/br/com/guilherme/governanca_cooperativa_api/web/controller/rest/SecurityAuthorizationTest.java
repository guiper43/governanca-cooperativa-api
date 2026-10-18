package br.com.guilherme.governanca_cooperativa_api.web.controller.rest;

import br.com.guilherme.governanca_cooperativa_api.config.SecurityConfig;
import br.com.guilherme.governanca_cooperativa_api.domain.dto.PautaOutput;
import br.com.guilherme.governanca_cooperativa_api.domain.dto.VotoOutput;
import br.com.guilherme.governanca_cooperativa_api.domain.enums.VotoEscolha;
import br.com.guilherme.governanca_cooperativa_api.service.PautaService;
import br.com.guilherme.governanca_cooperativa_api.service.ResultadoService;
import br.com.guilherme.governanca_cooperativa_api.service.VotoService;
import br.com.guilherme.governanca_cooperativa_api.web.assembler.rest.PautaRestAssembler;
import br.com.guilherme.governanca_cooperativa_api.web.assembler.rest.ResultadoRestAssembler;
import br.com.guilherme.governanca_cooperativa_api.web.assembler.rest.VotoRestAssembler;
import br.com.guilherme.governanca_cooperativa_api.web.dto.rest.pauta.PautaRequest;
import br.com.guilherme.governanca_cooperativa_api.web.dto.rest.pauta.PautaResponse;
import br.com.guilherme.governanca_cooperativa_api.web.dto.rest.voto.VotoRequest;
import br.com.guilherme.governanca_cooperativa_api.web.dto.rest.voto.VotoResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(
        controllers = {PautaController.class, VotoController.class},
        properties = {"security.rate-limit.max-requests-per-minute=3"}
)
@Import({SecurityConfig.class, br.com.guilherme.governanca_cooperativa_api.config.RateLimitFilter.class})
class SecurityAuthorizationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private br.com.guilherme.governanca_cooperativa_api.config.RateLimitFilter rateLimitFilter;

    @MockitoBean
    private PautaService pautaService;

    @MockitoBean
    private ResultadoService resultadoService;

    @MockitoBean
    private PautaRestAssembler pautaAssembler;

    @MockitoBean
    private ResultadoRestAssembler resultadoAssembler;

    @MockitoBean
    private VotoService votoService;

    @MockitoBean
    private VotoRestAssembler votoAssembler;

    @org.junit.jupiter.api.BeforeEach
    void setUp() {
        rateLimitFilter.clearCounters();
    }

    @Test
    void criarPauta_semToken_retorna401Unauthorized() throws Exception {
        PautaRequest req = new PautaRequest("Nova Pauta");
        mockMvc.perform(post("/v1/pautas")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.codigo").value("NAO_AUTENTICADO"));
    }

    @Test
    void criarPauta_comRoleCooperado_retorna403Forbidden() throws Exception {
        PautaRequest req = new PautaRequest("Nova Pauta");
        mockMvc.perform(post("/v1/pautas")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_COOPERADO")))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("ACESSO_NEGADO"));
    }

    @Test
    void criarPauta_comRoleAdmin_retorna201Created() throws Exception {
        UUID id = UUID.randomUUID();
        PautaRequest req = new PautaRequest("Nova Pauta");
        PautaOutput out = new PautaOutput(id, "Nova Pauta");
        when(pautaService.criar(any())).thenReturn(out);
        when(pautaAssembler.toResponse(any())).thenReturn(new PautaResponse(id, "Nova Pauta"));

        mockMvc.perform(post("/v1/pautas")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated());
    }

    @Test
    void votar_quandoCpfDoTokenDivergeDoPayload_retorna403Forbidden() throws Exception {
        UUID pautaId = UUID.randomUUID();
        VotoRequest req = new VotoRequest("11122233344", VotoEscolha.SIM);

        mockMvc.perform(post("/v1/pautas/{pautaId}/votos", pautaId)
                .with(jwt().jwt(j -> j.subject("99988877766")).authorities(new SimpleGrantedAuthority("ROLE_COOPERADO")))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("FORBIDDEN"));
    }

    @Test
    void votar_quandoCpfDoTokenCorrespondeAoPayload_retorna201Created() throws Exception {
        UUID pautaId = UUID.randomUUID();
        UUID protocolo = UUID.randomUUID();
        String cpf = "11122233344";
        VotoRequest req = new VotoRequest(cpf, VotoEscolha.SIM);
        VotoOutput out = new VotoOutput(protocolo, pautaId, "REGISTRADO");
        when(votoService.votar(any(), any())).thenReturn(out);
        when(votoAssembler.toResponse(any())).thenReturn(new VotoResponse(protocolo, pautaId, "REGISTRADO"));

        mockMvc.perform(post("/v1/pautas/{pautaId}/votos", pautaId)
                .with(jwt().jwt(j -> j.subject(cpf)).authorities(new SimpleGrantedAuthority("ROLE_COOPERADO")))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("REGISTRADO"));
    }

    @Test
    void requisicoesAcimaDoLimite_retorna429TooManyRequests() throws Exception {
        UUID pautaId = UUID.randomUUID();
        UUID protocolo = UUID.randomUUID();
        String cpf = "55566677788";
        VotoRequest req = new VotoRequest(cpf, VotoEscolha.SIM);
        VotoOutput out = new VotoOutput(protocolo, pautaId, "REGISTRADO");
        when(votoService.votar(any(), any())).thenReturn(out);
        when(votoAssembler.toResponse(any())).thenReturn(new VotoResponse(protocolo, pautaId, "REGISTRADO"));

        for (int i = 0; i < 3; i++) {
            mockMvc.perform(post("/v1/pautas/{pautaId}/votos", pautaId)
                    .with(jwt().jwt(j -> j.subject(cpf)).authorities(new SimpleGrantedAuthority("ROLE_COOPERADO")))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(objectMapper.writeValueAsString(req)))
                    .andExpect(status().isCreated());
        }

        mockMvc.perform(post("/v1/pautas/{pautaId}/votos", pautaId)
                .with(jwt().jwt(j -> j.subject(cpf)).authorities(new SimpleGrantedAuthority("ROLE_COOPERADO")))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.codigo").value("LIMITE_REQUISICOES_EXCEDIDO"));
    }

    @Test
    void actuatorSensivel_semToken_retorna401Unauthorized() throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/actuator/env"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void votar_quandoTokenSemSubjectOuSubjectEmBranco_retorna403Forbidden() throws Exception {
        UUID pautaId = UUID.randomUUID();
        VotoRequest req = new VotoRequest("11122233344", VotoEscolha.SIM);

        mockMvc.perform(post("/v1/pautas/{pautaId}/votos", pautaId)
                .with(jwt().jwt(j -> j.claims(c -> c.remove("sub"))).authorities(new SimpleGrantedAuthority("ROLE_COOPERADO")))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/v1/pautas/{pautaId}/votos", pautaId)
                .with(jwt().jwt(j -> j.subject("   ")).authorities(new SimpleGrantedAuthority("ROLE_COOPERADO")))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isForbidden());
    }

    @Test
    void requisicoesAnonimasComXForwardedForForjado_naoBypassamRateLimitPorIp() throws Exception {
        UUID pautaId = UUID.randomUUID();
        for (int i = 1; i <= 3; i++) {
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/v1/pautas/{id}", pautaId)
                    .header("X-Forwarded-For", "10.0.0." + i))
                    .andExpect(status().isUnauthorized());
        }

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/v1/pautas/{id}", pautaId)
                .header("X-Forwarded-For", "10.0.0.99"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.codigo").value("LIMITE_REQUISICOES_EXCEDIDO"));
        org.junit.jupiter.api.Assertions.assertEquals(1, rateLimitFilter.getTrackedKeysCount());
    }

    @Test
    void criarPauta_quandoStringExcedeStreamReadConstraintsOuJsonMalformado_retorna400PayloadInvalido() throws Exception {
        String hugeDescricao = "A".repeat(5000);
        String hugeJson = "{\"descricao\":\"" + hugeDescricao + "\"}";

        mockMvc.perform(post("/v1/pautas")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                .contentType(MediaType.APPLICATION_JSON)
                .content(hugeJson))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("PAYLOAD_INVALIDO"));

        mockMvc.perform(post("/v1/pautas")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"descricao\":"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("PAYLOAD_INVALIDO"));
    }

    @Test
    void dtoToString_eMascaramentoRateLimit_ocultamCpf() {
        VotoRequest req = new VotoRequest("12345678901", VotoEscolha.SIM);
        org.junit.jupiter.api.Assertions.assertFalse(req.toString().contains("12345678901"));
        org.junit.jupiter.api.Assertions.assertTrue(req.toString().contains("123*****01"));

        SecurityConfig config = new SecurityConfig("test-only-cpf-hash-pepper-256bits");
        org.junit.jupiter.api.Assertions.assertThrows(IllegalStateException.class,
                () -> config.fallbackJwtDecoder(""));
        org.junit.jupiter.api.Assertions.assertThrows(IllegalStateException.class,
                () -> config.fallbackJwtDecoder("curto-demais"));
    }
}
