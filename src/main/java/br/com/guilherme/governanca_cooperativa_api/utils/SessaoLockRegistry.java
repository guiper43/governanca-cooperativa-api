package br.com.guilherme.governanca_cooperativa_api.utils;

import java.util.UUID;
import java.util.concurrent.locks.Lock;
import java.util.concurrent.locks.ReadWriteLock;
import java.util.concurrent.locks.ReentrantReadWriteLock;

public final class SessaoLockRegistry {

    private static final int STRIPES = 64;
    private static final ReadWriteLock[] LOCKS = new ReadWriteLock[STRIPES];

    static {
        for (int i = 0; i < STRIPES; i++) {
            LOCKS[i] = new ReentrantReadWriteLock(true);
        }
    }

    private SessaoLockRegistry() {
    }

    public static Lock writeLock(UUID pautaId) {
        return lockFor(pautaId).writeLock();
    }

    public static Lock readLock(UUID pautaId) {
        return lockFor(pautaId).readLock();
    }

    private static ReadWriteLock lockFor(UUID pautaId) {
        int index = pautaId == null ? 0 : Math.floorMod(pautaId.hashCode(), STRIPES);
        return LOCKS[index];
    }
}
