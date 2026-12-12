package com.ossdigest.service;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

@Service
public class JwtService {

    private static final Logger log = LoggerFactory.getLogger(JwtService.class);
    private static final String DEFAULT_INSECURE_SECRET = "change-me-to-a-secure-256-bit-random-secret-key";

    private final SecretKey secretKey;

    public JwtService(@Value("${app.jwt-secret}") String secret) {
        if (DEFAULT_INSECURE_SECRET.equals(secret) || secret.length() < 32) {
            log.warn("Using default or short JWT secret; set a strong 256-bit JWT_SECRET outside local development");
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
        return Long.parseLong(claims.getSubject());
    }

    public String generateSubscriptionActionToken(Long userId, Long subscriptionId) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(String.valueOf(userId))
                .claim("subId", subscriptionId)
                .claim("purpose", "sub-action")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(30, ChronoUnit.DAYS)))
                .signWith(secretKey)
                .compact();
    }

    public SubscriptionAction parseSubscriptionActionToken(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(secretKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
        if (!"sub-action".equals(claims.get("purpose", String.class))) {
            throw new IllegalArgumentException("Invalid action token");
        }
        Long userId = Long.parseLong(claims.getSubject());
        Long subId = claims.get("subId", Number.class).longValue();
        return new SubscriptionAction(userId, subId);
    }

    public record SubscriptionAction(Long userId, Long subscriptionId) {
    }
}
