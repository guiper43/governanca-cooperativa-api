package br.com.guilherme.governanca_cooperativa_api.utils;

import br.com.guilherme.governanca_cooperativa_api.domain.enums.VotoEscolha;
import br.com.guilherme.governanca_cooperativa_api.domain.dto.VotoInput;

public class VotoServiceTestDataFactory {
    public static final String CPF_VALIDO = "12345678901";
    public static final String CPF_VALIDO_MASCARADO = "123*****01";
    public static final String CPF_INVALIDO = "00000000000";
    public static final String TEST_PEPPER = "test-only-cpf-hash-pepper-256bits";

    static {
        CpfUtils.configurePepper(TEST_PEPPER);
    }

    private VotoServiceTestDataFactory() {
    }

    public static VotoInput requestPadrao() {
        return request(CPF_VALIDO, VotoEscolha.SIM);
    }

    public static VotoInput request(String cpf, VotoEscolha escolha) {
        return new VotoInput(cpf, escolha);
    }

}
