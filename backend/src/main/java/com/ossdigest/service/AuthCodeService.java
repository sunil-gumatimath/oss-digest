package com.ossdigest.service;

import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class AuthCodeService {

    private static final long TTL_SECONDS = 60;

    private final SecureRandom secureRandom = new SecureRandom();
    private final Map<String, PendingCode> codes = new ConcurrentHashMap<>();

    public String issueCode(Long userId, String username) {
        purgeExpired();
        byte[] bytes = new byte[24];
        secureRandom.nextBytes(bytes);
        String code = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        codes.put(code, new PendingCode(userId, username, Instant.now().plusSeconds(TTL_SECONDS)));
        return code;
    }

    public Optional<PendingCode> consumeCode(String code) {
        if (code == null || code.isBlank()) {
            return Optional.empty();
        }
        purgeExpired();
        PendingCode pending = codes.remove(code.trim());
        if (pending == null || Instant.now().isAfter(pending.expiresAt())) {
            return Optional.empty();
        }
        return Optional.of(pending);
    }

    private void purgeExpired() {
        Instant now = Instant.now();
        codes.entrySet().removeIf(entry -> now.isAfter(entry.getValue().expiresAt()));
    }

    public record PendingCode(Long userId, String username, Instant expiresAt) {
    }
}
