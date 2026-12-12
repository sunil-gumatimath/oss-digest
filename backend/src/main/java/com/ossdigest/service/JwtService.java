package com.ossdigest.service;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.Set;

@Service
public class JwtService {

    private static final String DEFAULT_INSECURE_SECRET = "change-me-to-a-secure-256-bit-random-secret-key";
    private static final String PURPOSE_SESSION = "session";
    private static final String PURPOSE_SUB_ACTION_PREFIX = "sub-action:";
    private static final Set<String> ALLOWED_ACTIONS = Set.of("pause", "unsubscribe");

    private final SecretKey secretKey;

    public JwtService(@Value("${app.jwt-secret:}") String secret) {
        if (secret == null || secret.isBlank() || secret.length() < 32 || DEFAULT_INSECURE_SECRET.equals(secret.trim())) {
            throw new IllegalStateException(
                    "JWT_SECRET must be set to a non-default secret of at least 32 characters"
            );
        }
        this.secretKey = deriveKey(secret);
    }

    private SecretKey deriveKey(String secret) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256")
                    .digest(secret.getBytes(StandardCharsets.UTF_8));
            return Keys.hmacShaKeyFor(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    public String generateToken(Long userId, String username) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(String.valueOf(userId))
                .claim("username", username)
                .claim("purpose", PURPOSE_SESSION)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(7, ChronoUnit.DAYS)))
                .signWith(secretKey)
                .compact();
    }

    public Long parseUserId(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(secretKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
        if (!PURPOSE_SESSION.equals(claims.get("purpose", String.class))) {
            throw new IllegalArgumentException("Invalid session token");
        }
        String subject = claims.getSubject();
        if (subject == null || subject.isBlank()) {
            throw new IllegalArgumentException("Missing token subject");
        }
        return Long.parseLong(subject);
    }

    public String generateSubscriptionActionToken(Long userId, Long subscriptionId, String action) {
        if (action == null || !ALLOWED_ACTIONS.contains(action)) {
            throw new IllegalArgumentException("Unsupported subscription action: " + action);
        }
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(String.valueOf(userId))
                .claim("subId", subscriptionId)
                .claim("purpose", PURPOSE_SUB_ACTION_PREFIX + action)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(30, ChronoUnit.DAYS)))
                .signWith(secretKey)
                .compact();
    }

    public SubscriptionAction parseSubscriptionActionToken(String token, String expectedAction) {
        if (expectedAction == null || !ALLOWED_ACTIONS.contains(expectedAction)) {
            throw new IllegalArgumentException("Unsupported subscription action");
        }
        Claims claims = Jwts.parser()
                .verifyWith(secretKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
        String expectedPurpose = PURPOSE_SUB_ACTION_PREFIX + expectedAction;
        if (!expectedPurpose.equals(claims.get("purpose", String.class))) {
            throw new IllegalArgumentException("Invalid action token");
        }
        String subject = claims.getSubject();
        Number subIdNum = claims.get("subId", Number.class);
        if (subject == null || subject.isBlank() || subIdNum == null) {
            throw new IllegalArgumentException("Malformed action token");
        }
        Long userId = Long.parseLong(subject);
        return new SubscriptionAction(userId, subIdNum.longValue(), expectedAction);
    }

    public record SubscriptionAction(Long userId, Long subscriptionId, String action) {
    }
}
