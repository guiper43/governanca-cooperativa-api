package br.com.guilherme.governanca_cooperativa_api.utils;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

public class CpfUtils {
    private static final int MIN_PEPPER_LENGTH = 16;
    private static volatile String configuredPepper;

    public static void configurePepper(String pepper) {
        if (pepper == null || pepper.trim().length() < MIN_PEPPER_LENGTH) {
            throw new IllegalStateException(
                    "A propriedade security.cpf.pepper (CPF_HASH_PEPPER) deve ser configurada com pelo menos "
                            + MIN_PEPPER_LENGTH + " caracteres");
        }
        configuredPepper = pepper;
    }

    public static void clearConfiguredPepper() {
        configuredPepper = null;
    }

    public static String mascararCpf(String cpf) {
        if (cpf == null || cpf.length() != 11) {
            return "***";
        }
        return cpf.substring(0, 3) + "*****" + cpf.substring(9);
    }

    public static String hashCpf(String cpf) {
        if (cpf == null) {
            throw new IllegalArgumentException("CPF nao pode ser nulo");
        }
        String pepper = resolvePepper();
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest((pepper + ":" + cpf).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("Algoritmo de hash nao disponivel", e);
        }
    }

    private static String resolvePepper() {
        String pepper = configuredPepper;
        if (pepper == null || pepper.isBlank()) {
            pepper = System.getProperty("CPF_HASH_PEPPER");
        }
        if (pepper == null || pepper.isBlank()) {
            pepper = System.getenv("CPF_HASH_PEPPER");
        }
        if (pepper == null || pepper.trim().length() < MIN_PEPPER_LENGTH) {
            throw new IllegalStateException(
                    "A propriedade security.cpf.pepper (CPF_HASH_PEPPER) deve ser configurada com pelo menos "
                            + MIN_PEPPER_LENGTH + " caracteres");
        }
        return pepper;
    }
}
