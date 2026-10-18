package br.com.guilherme.governanca_cooperativa_api.web.controller.rest;

import br.com.guilherme.governanca_cooperativa_api.doc.VotoControllerDoc;
import br.com.guilherme.governanca_cooperativa_api.domain.dto.VotoOutput;
import br.com.guilherme.governanca_cooperativa_api.service.VotoService;
import br.com.guilherme.governanca_cooperativa_api.web.assembler.rest.VotoRestAssembler;
import br.com.guilherme.governanca_cooperativa_api.web.dto.rest.voto.VotoRequest;
import br.com.guilherme.governanca_cooperativa_api.web.dto.rest.voto.VotoResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@RestController
@RequestMapping("/v1/pautas/{pautaId}/votos")
@RequiredArgsConstructor
@Validated
@Slf4j
public class VotoController implements VotoControllerDoc {
    private final VotoService service;
    private final VotoRestAssembler votoAssembler;

    @Override
    @PostMapping
    public ResponseEntity<VotoResponse> votar(
            @PathVariable UUID pautaId, @Valid @RequestBody VotoRequest request) {
        log.info("Requisicao de voto recebida. pautaId={}", pautaId);
        validarTitularidadeToken(request.associadoId(), pautaId);
        var input = votoAssembler.toInput(request);
        VotoOutput output = service.votar(pautaId, input);
        var response = votoAssembler.toResponse(output);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    private void validarTitularidadeToken(String associadoId, UUID pautaId) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            log.warn("Tentativa de voto sem autenticacao valida. pautaId={}", pautaId);
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "O CPF informado não corresponde ao associado autenticado no token");
        }
        String subject = authentication.getName();
        if (subject == null || subject.isBlank() || !subject.equals(associadoId)) {
            log.warn("Tentativa de voto com CPF divergente ou ausente no token autenticado. pautaId={}", pautaId);
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "O CPF informado não corresponde ao associado autenticado no token");
        }
    }
}
