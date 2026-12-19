package com.ossdigest.controller;

import com.ossdigest.model.User;
import com.ossdigest.repository.UserRepository;
import com.ossdigest.service.TelegramDeliveryService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.HexFormat;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/settings")
public class SettingsController {

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Duration TELEGRAM_LINK_TTL = Duration.ofMinutes(30);
    private final SecureRandom secureRandom = new SecureRandom();

    private final UserRepository userRepository;
    private final TelegramDeliveryService telegramDeliveryService;

    public SettingsController(
            UserRepository userRepository,
            TelegramDeliveryService telegramDeliveryService
    ) {
        this.userRepository = userRepository;
        this.telegramDeliveryService = telegramDeliveryService;
    }

    @GetMapping
    public SettingsResponse getSettings(Authentication authentication) {
        User user = getUser(authentication);
        return SettingsResponse.from(user, telegramDeliveryService.getBotUsername());
    }

    @PatchMapping
    @Transactional
    public SettingsResponse updateSettings(
            Authentication authentication,
            @RequestBody UpdateSettingsRequest request
    ) {
        User user = getUser(authentication);
        if (request.email() != null) {
            String trimmedEmail = request.email().trim();
            if (trimmedEmail.isEmpty()) {
                user.setEmail(null);
            } else {
                if (trimmedEmail.length() > 255 || !EMAIL_PATTERN.matcher(trimmedEmail).matches()) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid email address");
                }
                user.setEmail(trimmedEmail);
            }
        }
        if (request.timezone() != null) {
            try {
                ZoneId.of(request.timezone().trim());
            } catch (Exception e) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid timezone: " + request.timezone());
            }
            user.setTimezone(request.timezone().trim());
        }
        if (request.digestFrequency() != null) {
            String freq = request.digestFrequency().trim().toUpperCase();
            if (!freq.equals("DAILY") && !freq.equals("WEEKLY")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "digestFrequency must be DAILY or WEEKLY");
            }
            user.setDigestFrequency(freq);
        }
        if (request.preferredHour() != null) {
            if (request.preferredHour() < 0 || request.preferredHour() > 23) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "preferredHour must be 0..23");
            }
            user.setPreferredHour(request.preferredHour());
        }
        user = userRepository.save(user);
        return SettingsResponse.from(user, telegramDeliveryService.getBotUsername());
    }

    @PostMapping("/telegram/link")
    @Transactional
    public TelegramLinkResponse createTelegramLink(Authentication authentication) {
        User user = getUser(authentication);
        byte[] bytes = new byte[16];
        secureRandom.nextBytes(bytes);
        String token = HexFormat.of().formatHex(bytes);
        user.setTelegramLinkToken(token);
        user.setTelegramLinkTokenExpiresAt(Instant.now().plus(TELEGRAM_LINK_TTL));
        userRepository.save(user);

        String botUsername = telegramDeliveryService.getBotUsername();
        String deepLink = botUsername.isBlank()
                ? ""
                : "https://t.me/" + botUsername + "?start=" + token;
        return new TelegramLinkResponse(token, botUsername, deepLink);
    }

    @PostMapping("/telegram/verify")
    @Transactional
    public SettingsResponse verifyTelegramLink(Authentication authentication) {
        User user = getUser(authentication);
        if (user.getTelegramLinkToken() == null || user.getTelegramLinkToken().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Generate a Telegram link first");
        }
        if (user.getTelegramLinkTokenExpiresAt() != null && Instant.now().isAfter(user.getTelegramLinkTokenExpiresAt())) {
            user.setTelegramLinkToken(null);
            user.setTelegramLinkTokenExpiresAt(null);
            userRepository.save(user);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Telegram link token expired. Generate a new link.");
        }
        String chatId = telegramDeliveryService.pollForLinkToken(user.getTelegramLinkToken())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "No /start message found yet. Open the Telegram link, press Start, then click Verify."
                ));
        user.setTelegramChatId(chatId);
        user.setTelegramLinkToken(null);
        user.setTelegramLinkTokenExpiresAt(null);
        user = userRepository.save(user);
        return SettingsResponse.from(user, telegramDeliveryService.getBotUsername());
    }

    @DeleteMapping("/telegram")
    @Transactional
    public SettingsResponse unlinkTelegram(Authentication authentication) {
        User user = getUser(authentication);
        user.setTelegramChatId(null);
        user.setTelegramLinkToken(null);
        user.setTelegramLinkTokenExpiresAt(null);
        user = userRepository.save(user);
        return SettingsResponse.from(user, telegramDeliveryService.getBotUsername());
    }

    private User getUser(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof Long userId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
    }

    public record UpdateSettingsRequest(
            String email,
            String timezone,
            String digestFrequency,
            Short preferredHour
    ) {
    }

    public record TelegramLinkResponse(String token, String botUsername, String deepLink) {
    }

    public record SettingsResponse(
            String email,
            String timezone,
            String digestFrequency,
            short preferredHour,
            boolean telegramLinked,
            String telegramBotUsername
    ) {
        public static SettingsResponse from(User u, String botUsername) {
            return new SettingsResponse(
                    u.getEmail(),
                    u.getTimezone(),
                    u.getDigestFrequency(),
                    u.getPreferredHour(),
                    u.getTelegramChatId() != null && !u.getTelegramChatId().isBlank(),
                    botUsername
            );
        }
    }
}
