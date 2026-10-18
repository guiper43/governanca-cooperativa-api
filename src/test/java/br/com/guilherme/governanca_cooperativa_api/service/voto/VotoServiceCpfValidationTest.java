package br.com.guilherme.governanca_cooperativa_api.service.voto;

import br.com.guilherme.governanca_cooperativa_api.domain.dto.VotoInput;
import br.com.guilherme.governanca_cooperativa_api.domain.enums.CpfValidationStatus;
import br.com.guilherme.governanca_cooperativa_api.domain.repository.RegistroParticipacaoRepository;
import br.com.guilherme.governanca_cooperativa_api.domain.repository.SessaoRepository;
import br.com.guilherme.governanca_cooperativa_api.domain.repository.UrnaVotoRepository;
import br.com.guilherme.governanca_cooperativa_api.exception.BusinessException;
import br.com.guilherme.governanca_cooperativa_api.service.PautaService;
import br.com.guilherme.governanca_cooperativa_api.service.VotoService;
import br.com.guilherme.governanca_cooperativa_api.service.gateway.CpfValidatorGateway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static br.com.guilherme.governanca_cooperativa_api.utils.DomainTestDataFactory.pautaPadrao;
import static br.com.guilherme.governanca_cooperativa_api.utils.DomainTestDataFactory.sessaoAberta;
import static br.com.guilherme.governanca_cooperativa_api.utils.DomainTestDataFactory.uuid;
import static br.com.guilherme.governanca_cooperativa_api.utils.VotoServiceTestDataFactory.requestPadrao;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VotoServiceCpfValidationTest {

    @Mock
    private RegistroParticipacaoRepository registroParticipacaoRepository;

    @Mock
    private UrnaVotoRepository urnaVotoRepository;

    @Mock
    private SessaoRepository sessaoRepository;

    @Mock
    private PautaService pautaService;

    @Mock
    private CpfValidatorGateway cpfValidatorGateway;

    @InjectMocks
    private VotoService votoService;

    @Test
    void votar_quandoCpfInapto_lancaBusinessException() {
        UUID pautaId = uuid("33333333-3333-3333-3333-333333333333");
        VotoInput request = requestPadrao();

        var pauta = pautaPadrao(pautaId);
        var sessao = sessaoAberta(pauta, UUID.randomUUID());
        when(sessaoRepository.findByPautaId(pautaId)).thenReturn(Optional.of(sessao));
        when(cpfValidatorGateway.validar(request.associadoId())).thenReturn(CpfValidationStatus.UNABLE_TO_VOTE);

        BusinessException ex = assertThrows(BusinessException.class, () -> votoService.votar(pautaId, request));
        assertEquals("CPF nao esta apto a votar", ex.getMessage());

        verify(sessaoRepository).findByPautaId(pautaId);
        verify(cpfValidatorGateway).validar(request.associadoId());
        verifyNoInteractions(registroParticipacaoRepository, urnaVotoRepository, pautaService);
    }

    @Test
    void votar_quandoStatusCpfRetornadoForNulo_lancaBusinessException() {
        UUID pautaId = uuid("33333333-3333-3333-3333-333333333333");
        VotoInput request = requestPadrao();

        var pauta = pautaPadrao(pautaId);
        var sessao = sessaoAberta(pauta, UUID.randomUUID());
        when(sessaoRepository.findByPautaId(pautaId)).thenReturn(Optional.of(sessao));
        when(cpfValidatorGateway.validar(request.associadoId())).thenReturn(null);

        BusinessException ex = assertThrows(BusinessException.class, () -> votoService.votar(pautaId, request));
        assertEquals("CPF nao esta apto a votar", ex.getMessage());

        verifyNoInteractions(registroParticipacaoRepository, urnaVotoRepository, pautaService);
    }

    @Test
    void gateway_quando404MesmoComFallbackHabilitado_rejeitaComNotFound() {
        var client = org.mockito.Mockito.mock(br.com.guilherme.governanca_cooperativa_api.client.CpfValidationClient.class);
        var localValidator = new br.com.guilherme.governanca_cooperativa_api.utils.validation.CpfLocalValidator(
                new br.com.guilherme.governanca_cooperativa_api.config.CpfValidationProperties("http://localhost", true, true, java.util.Set.of()));
        var props = new br.com.guilherme.governanca_cooperativa_api.config.CpfValidationProperties("http://localhost", true, true, java.util.Set.of());
        var gateway = new br.com.guilherme.governanca_cooperativa_api.infrastructure.gateway.CpfValidatorGatewayImpl(client, localValidator, props);

        feign.Request feignReq = feign.Request.create(feign.Request.HttpMethod.GET, "/users/123", java.util.Map.of(), null, java.nio.charset.StandardCharsets.UTF_8, null);
        when(client.buscarStatusCpf(requestPadrao().associadoId()))
                .thenThrow(new feign.FeignException.NotFound("Not found", feignReq, null, null));

        org.springframework.web.server.ResponseStatusException ex = assertThrows(
                org.springframework.web.server.ResponseStatusException.class,
                () -> gateway.validar(requestPadrao().associadoId()));
        assertEquals(org.springframework.http.HttpStatus.NOT_FOUND, ex.getStatusCode());

        when(client.buscarStatusCpf("99999999999"))
                .thenReturn(new br.com.guilherme.governanca_cooperativa_api.client.dto.CpfValidationResponse(null));
        org.springframework.web.server.ResponseStatusException exNull = assertThrows(
                org.springframework.web.server.ResponseStatusException.class,
                () -> gateway.validar("99999999999"));
        assertEquals(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE, exNull.getStatusCode());
    }
}
