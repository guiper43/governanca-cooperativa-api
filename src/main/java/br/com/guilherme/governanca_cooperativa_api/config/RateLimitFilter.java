package br.com.guilherme.governanca_cooperativa_api.config;

import br.com.guilherme.governanca_cooperativa_api.exception.ApiErrorDto;
import br.com.guilherme.governanca_cooperativa_api.utils.CpfUtils;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Comparator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
@Slf4j
public class RateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_DURATION_MS = 60_000L;
    private static final int DEFAULT_MAX_TRACKED_KEYS = 10_000;

    private final ObjectMapper objectMapper;
    private final boolean enabled;
    private final int maxRequestsPerMinute;
    private final int maxTrackedKeys;
    private final Map<String, WindowCounter> counters = new ConcurrentHashMap<>();

    public RateLimitFilter(
            ObjectMapper objectMapper,
            boolean enabled,
            int maxRequestsPerMinute) {
        this(objectMapper, enabled, maxRequestsPerMinute, DEFAULT_MAX_TRACKED_KEYS);
    }

    @Autowired
    public RateLimitFilter(
            ObjectMapper objectMapper,
            @Value("${security.rate-limit.enabled:true}") boolean enabled,
            @Value("${security.rate-limit.max-requests-per-minute:60}") int maxRequestsPerMinute,
            @Value("${security.rate-limit.max-tracked-keys:10000}") int maxTrackedKeys) {
        this.objectMapper = objectMapper;
        this.enabled = enabled;
        this.maxRequestsPerMinute = maxRequestsPerMinute;
        this.maxTrackedKeys = Math.max(1, maxTrackedKeys);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        if (!enabled || !isRateLimitedEndpoint(request)) {
            filterChain.doFilter(request, response);
            return;
        }

        long now = System.currentTimeMillis();
        String clientKey = resolveClientKey(request);
        WindowCounter counter = obtainCounter(clientKey, now);

        if (!counter.tryAcquire(maxRequestsPerMinute, now)) {
            log.warn("Rate limit excedido. uri={} clientKey={}", request.getRequestURI(), mascararClientKey(clientKey));
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setHeader("Retry-After", "60");
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            ApiErrorDto error = new ApiErrorDto(
                    "LIMITE_REQUISICOES_EXCEDIDO",
                    "Muitas requisições em um curto período. Tente novamente mais tarde.",
                    request.getRequestURI());
            response.getWriter().write(objectMapper.writeValueAsString(error));
            return;
        }

        filterChain.doFilter(request, response);
    }

    private WindowCounter obtainCounter(String clientKey, long now) {
        WindowCounter existing = counters.get(clientKey);
        if (existing != null) {
            return existing;
        }
        evictExpiredEntries(now);
        if (counters.size() >= maxTrackedKeys) {
            evictOldestEntry();
        }
        return counters.computeIfAbsent(clientKey, k -> new WindowCounter(now));
    }

    public void evictExpiredEntries(long now) {
        counters.entrySet().removeIf(entry -> entry.getValue().isExpired(now));
    }

    private void evictOldestEntry() {
        counters.entrySet().stream()
                .min(Comparator.comparingLong(e -> e.getValue().getWindowStartMillis()))
                .map(Map.Entry::getKey)
                .ifPresent(counters::remove);
    }

    private boolean isRateLimitedEndpoint(HttpServletRequest request) {
        String uri = request.getRequestURI();
        return uri != null && (uri.startsWith("/v1/") || uri.startsWith("/mobile/v1/"));
    }

    private String resolveClientKey(HttpServletRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null
                && auth.isAuthenticated()
                && !(auth instanceof AnonymousAuthenticationToken)
                && auth.getName() != null
                && !auth.getName().isBlank()) {
            return "user:" + auth.getName();
        }
        return "ip:" + request.getRemoteAddr();
    }

    static String mascararClientKey(String clientKey) {
        if (clientKey == null) {
            return "***";
        }
        if (clientKey.startsWith("user:")) {
            String principal = clientKey.substring("user:".length());
            String digits = principal.replaceAll("\\D", "");
            if (digits.length() == 11) {
                return "user:" + CpfUtils.mascararCpf(digits);
            }
            if (principal.length() <= 4) {
                return "user:***";
            }
            return "user:" + principal.substring(0, 2) + "***" + principal.substring(principal.length() - 2);
        }
        return clientKey;
    }

    public void clearCounters() {
        counters.clear();
    }

    public int getTrackedKeysCount() {
        return counters.size();
    }

    private static class WindowCounter {
        private long windowStartMillis;
        private final AtomicInteger count = new AtomicInteger(0);

        WindowCounter(long now) {
            this.windowStartMillis = now;
        }

        synchronized boolean tryAcquire(int maxRequests, long now) {
            if (isExpired(now)) {
                windowStartMillis = now;
                count.set(1);
                return true;
            }
            return count.incrementAndGet() <= maxRequests;
        }

        synchronized boolean isExpired(long now) {
            return now - windowStartMillis >= WINDOW_DURATION_MS;
        }

        synchronized long getWindowStartMillis() {
            return windowStartMillis;
        }
    }
}
