package br.com.guilherme.governanca_cooperativa_api.domain.dto;

import br.com.guilherme.governanca_cooperativa_api.domain.enums.VotoEscolha;
import br.com.guilherme.governanca_cooperativa_api.utils.CpfUtils;

public record VotoInput(
        String associadoId,
        VotoEscolha votoEscolha) {

    @Override
    public String toString() {
        return "VotoInput[associadoId=" + CpfUtils.mascararCpf(associadoId) + ", votoEscolha=" + votoEscolha + "]";
    }
}
