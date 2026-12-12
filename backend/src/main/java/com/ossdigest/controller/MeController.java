package com.ossdigest.controller;

import com.ossdigest.model.User;
import com.ossdigest.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/me")
public class MeController {

    private final UserRepository userRepository;

    public MeController(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @GetMapping
    public UserResponse me(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof Long userId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        return new UserResponse(
                user.getId(),
                user.getGithubId(),
                user.getUsername(),
                user.getEmail(),
                user.getTimezone(),
                user.getDigestFrequency(),
                user.getPreferredHour()
        );
    }

    public record UserResponse(
            Long id,
            Long githubId,
            String username,
            String email,
            String timezone,
            String digestFrequency,
            short preferredHour
    ) {
    }
}
