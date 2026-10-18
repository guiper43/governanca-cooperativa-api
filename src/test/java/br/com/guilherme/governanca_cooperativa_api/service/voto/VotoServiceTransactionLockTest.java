package br.com.guilherme.governanca_cooperativa_api.service.voto;

import br.com.guilherme.governanca_cooperativa_api.domain.dto.VotoInput;
import br.com.guilherme.governanca_cooperativa_api.domain.enums.CpfValidationStatus;
import br.com.guilherme.governanca_cooperativa_api.domain.repository.RegistroParticipacaoRepository;
import br.com.guilherme.governanca_cooperativa_api.domain.repository.SessaoRepository;
import br.com.guilherme.governanca_cooperativa_api.domain.repository.UrnaVotoRepository;
import br.com.guilherme.governanca_cooperativa_api.service.PautaService;
import br.com.guilherme.governanca_cooperativa_api.service.VotoService;
import br.com.guilherme.governanca_cooperativa_api.service.gateway.CpfValidatorGateway;
import br.com.guilherme.governanca_cooperativa_api.utils.SessaoLockRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionSystemException;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static br.com.guilherme.governanca_cooperativa_api.utils.DomainTestDataFactory.*;
import static br.com.guilherme.governanca_cooperativa_api.utils.VotoServiceTestDataFactory.requestPadrao;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class VotoServiceTransactionLockTest {
    private final UUID pautaId = UUID.randomUUID();
    private final UrnaVotoRepository urnaRepository = mock(UrnaVotoRepository.class);
    private final ProbeTransactionManager transactionManager = new ProbeTransactionManager();
    private VotoService service;
    private VotoInput request;

    @BeforeEach
    void setUp() {
        request = requestPadrao();
        var pauta = pautaPadrao(pautaId);
        var sessoes = mock(SessaoRepository.class);
        var pautas = mock(PautaService.class);
        var gateway = mock(CpfValidatorGateway.class);
        when(sessoes.findByPautaId(pautaId)).thenReturn(Optional.of(sessaoAberta(pauta, UUID.randomUUID())));
        when(pautas.buscarEntidade(pautaId)).thenReturn(pauta);
        when(gateway.validar(request.associadoId())).thenReturn(CpfValidationStatus.ABLE_TO_VOTE);
        var target = new VotoService(mock(RegistroParticipacaoRepository.class), urnaRepository,
                sessoes, pautas, gateway);
        var interceptor = new TransactionInterceptor();
        interceptor.setTransactionManager(transactionManager);
        interceptor.setTransactionAttributeSource(new AnnotationTransactionAttributeSource());
        var factory = new ProxyFactory(target);
        factory.addAdvice(interceptor);
        service = (VotoService) factory.getProxy();
    }

    @Test
    void mantemLockDuranteCommitELiberaAposConclusao() {
        service.votar(pautaId, request);
        assertEquals(1, transactionManager.commits);
        assertTrue(otherThreadCanAcquire());
    }

    @Test
    void mantemLockDuranteRollbackELiberaAposFalhaDePersistencia() {
        when(urnaRepository.save(any())).thenThrow(new IllegalStateException("falha simulada"));
        assertThrows(IllegalStateException.class, () -> service.votar(pautaId, request));
        assertEquals(1, transactionManager.rollbacks);
        assertTrue(otherThreadCanAcquire());
    }

    @Test
    void liberaLockMesmoQuandoCommitFalha() {
        transactionManager.failCommit = true;
        assertThrows(TransactionSystemException.class, () -> service.votar(pautaId, request));
        assertEquals(1, transactionManager.commits);
        assertTrue(otherThreadCanAcquire());
    }

    @Test
    void aguardaConclusaoDaTransacaoExterna() {
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            service.votar(pautaId, request);
            assertEquals(0, transactionManager.commits);
            assertFalse(otherThreadCanAcquire());
        });
        assertEquals(1, transactionManager.commits);
        assertTrue(otherThreadCanAcquire());
    }

    private boolean otherThreadCanAcquire() {
        try (var executor = Executors.newSingleThreadExecutor()) {
            return executor.submit(() -> {
                var lock = SessaoLockRegistry.writeLock(pautaId);
                if (!lock.tryLock()) {
                    return false;
                }
                try {
                    return true;
                } finally {
                    lock.unlock();
                }
            }).get(5, TimeUnit.SECONDS);
        } catch (Exception e) {
            throw new AssertionError("Falha ao verificar o lock em outra thread", e);
        }
    }

    // Usa o ciclo transacional real do Spring; apenas o recurso de banco e simulado.
    private class ProbeTransactionManager extends AbstractPlatformTransactionManager {
        private boolean active;
        private boolean failCommit;
        private int commits;
        private int rollbacks;

        @Override
        protected Object doGetTransaction() {
            return this;
        }

        @Override
        protected boolean isExistingTransaction(Object transaction) {
            return active;
        }

        @Override
        protected void doBegin(Object transaction, TransactionDefinition definition) {
            active = true;
        }

        @Override
        protected void doCommit(DefaultTransactionStatus status) {
            assertFalse(otherThreadCanAcquire(), "Resultado nao pode adquirir lock antes do commit");
            commits++;
            if (failCommit) {
                throw new TransactionSystemException("falha simulada de commit");
            }
        }

        @Override
        protected void doRollback(DefaultTransactionStatus status) {
            assertFalse(otherThreadCanAcquire(), "Lock deve proteger tambem o rollback");
            rollbacks++;
        }

        @Override
        protected void doCleanupAfterCompletion(Object transaction) {
            active = false;
        }
    }
}
