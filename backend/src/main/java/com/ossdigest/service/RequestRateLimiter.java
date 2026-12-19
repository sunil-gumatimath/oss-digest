package com.ossdigest.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

@Service
public class RequestRateLimiter {

    private static final Logger log = LoggerFactory.getLogger(RequestRateLimiter.class);

    private final Map<String, Deque<Instant>> buckets = new ConcurrentHashMap<>();

    public void checkLimit(String key, int maxRequests, Duration window, String message) {
        Instant now = Instant.now();
        Instant cutoff = now.minus(window);
        AtomicBoolean rejected = new AtomicBoolean(false);
        buckets.compute(key, (ignored, existing) -> {
            Deque<Instant> timestamps = existing != null ? existing : new ArrayDeque<>();
            while (!timestamps.isEmpty() && timestamps.peekFirst().isBefore(cutoff)) {
                timestamps.removeFirst();
            }
            if (timestamps.size() >= maxRequests) {
                rejected.set(true);
                return timestamps;
            }
            timestamps.addLast(now);
            return timestamps;
        });
        if (buckets.size() > 10000) {
            buckets.keySet().forEach(k -> buckets.computeIfPresent(k, (ignored, q) ->
                    q.isEmpty() || q.peekLast().isBefore(cutoff) ? null : q));
        }
        if (rejected.get()) {
            log.warn("Rate limit exceeded for {}", key);
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, message);
        }
    }
}
