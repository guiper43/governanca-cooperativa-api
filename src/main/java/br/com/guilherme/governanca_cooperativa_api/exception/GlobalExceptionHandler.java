package br.com.guilherme.governanca_cooperativa_api.exception;

import feign.FeignException;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {
    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ApiErrorDto> handleBusiness(BusinessException ex, HttpServletRequest request) {
        log.warn("Violação de regra de negócio. uri={} motivo={}", request.getRequestURI(), ex.getMessage());
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
            .body(new ApiErrorDto("REGRA_DE_NEGOCIO", ex.getMessage(), request.getRequestURI()));
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ApiErrorDto> handleResponseStatus(ResponseStatusException ex, HttpServletRequest request) {
        HttpStatus status = HttpStatus.valueOf(ex.getStatusCode().value());
        String codigo = status.name();
        String mensagem = ex.getReason() != null ? ex.getReason() : "Erro";

        log.warn("Erro de requisição. uri={} status={} msg={}", request.getRequestURI(), status, mensagem);

        return ResponseEntity.status(status)
            .body(new ApiErrorDto(codigo, mensagem, request.getRequestURI()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorDto> handleValidation(MethodArgumentNotValidException ex,
                                                        HttpServletRequest request) {
        String mensagem = ex.getBindingResult().getFieldErrors().stream()
            .findFirst()
            .map(err -> err.getField() + ": " + err.getDefaultMessage())
            .orElse("Dados inválidos");

        log.warn("Erro de validação de dados. uri={} msg={}", request.getRequestURI(), mensagem);

        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
            .body(new ApiErrorDto("VALIDACAO", mensagem, request.getRequestURI()));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiErrorDto> handleMessageNotReadable(HttpMessageNotReadableException ex,
                                                                HttpServletRequest request) {
        log.warn("Corpo da requisição inválido ou excedeu limites de leitura. uri={}", request.getRequestURI());
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
            .body(new ApiErrorDto("PAYLOAD_INVALIDO", "Corpo da requisição malformado ou excede os limites permitidos",
                request.getRequestURI()));
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ApiErrorDto> handleTypeMismatch(MethodArgumentTypeMismatchException ex,
                                                          HttpServletRequest request) {
        log.warn("Parâmetro de requisição com tipo inválido. uri={} param={}", request.getRequestURI(), ex.getName());
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
            .body(new ApiErrorDto("PARAMETRO_INVALIDO", "Parâmetro inválido: " + ex.getName(),
                request.getRequestURI()));
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ApiErrorDto> handleMediaTypeNotSupported(HttpMediaTypeNotSupportedException ex,
                                                                   HttpServletRequest request) {
        log.warn("Tipo de mídia não suportado. uri={}", request.getRequestURI());
        return ResponseEntity.status(HttpStatus.UNSUPPORTED_MEDIA_TYPE)
            .body(new ApiErrorDto("MIDIA_NAO_SUPORTADA", "Content-Type não suportado", request.getRequestURI()));
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiErrorDto> handleMethodNotSupported(HttpRequestMethodNotSupportedException ex,
                                                                HttpServletRequest request) {
        log.warn("Método HTTP não suportado. uri={} method={}", request.getRequestURI(), ex.getMethod());
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
            .body(new ApiErrorDto("METODO_NAO_PERMITIDO", "Método HTTP não suportado", request.getRequestURI()));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ApiErrorDto> handleNoResourceFound(NoResourceFoundException ex,
                                                             HttpServletRequest request) {
        log.warn("Recurso não encontrado. uri={}", request.getRequestURI());
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
            .body(new ApiErrorDto("NAO_ENCONTRADO", "Recurso não encontrado", request.getRequestURI()));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiErrorDto> handleAccessDenied(AccessDeniedException ex, HttpServletRequest request) {
        log.warn("Acesso negado. uri={}", request.getRequestURI());
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
            .body(new ApiErrorDto("ACESSO_NEGADO", "Permissão insuficiente para acessar este recurso",
                request.getRequestURI()));
    }

    @ExceptionHandler(FeignException.NotFound.class)
    public ResponseEntity<ApiErrorDto> handleCpfNotFound(FeignException.NotFound ex, HttpServletRequest request) {
        log.warn("CPF não encontrado na validação externa. uri={}", request.getRequestURI());
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
            .body(new ApiErrorDto("CPF_NAO_ENCONTRADO", "CPF inválido ou não encontrado na base externa",
                request.getRequestURI()));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiErrorDto> handleConflictApiErrorDtoResponseEntity(DataIntegrityViolationException ex,
                                                                               HttpServletRequest request) {
        log.warn("Conflito de integridade de dados. uri={}", request.getRequestURI());
        return ResponseEntity.status(HttpStatus.CONFLICT)
            .body(new ApiErrorDto("CONFLITO", "Violação de integridade", request.getRequestURI()));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorDto> handleGenericApiErrorDtoResponseEntity(Exception ex,
                                                                              HttpServletRequest request) {
        log.error("Erro interno inesperado processando requisição. uri={} msg={}", request.getRequestURI(),
            ex.getMessage(), ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
            .body(new ApiErrorDto("ERRO_INTERNO", "Ocorreu um erro inesperado", request.getRequestURI()));
    }

}