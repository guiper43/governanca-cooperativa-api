package br.com.guilherme.governanca_cooperativa_api.web.dto.rest.sessao;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;

public record SessaoRequest(
    @Schema(description = "Duração da sessão em minutos. Se nulo, assume o padrão de 1 minuto.", example = "60", requiredMode = Schema.RequiredMode.NOT_REQUIRED)
    @Max(10080)
    Integer duracaoMinutos) {
}
