package br.com.guilherme.governanca_cooperativa_api.service.gateway;

import br.com.guilherme.governanca_cooperativa_api.domain.enums.CpfValidationStatus;

public interface CpfValidatorGateway {
    CpfValidationStatus validar(String cpf);
}
