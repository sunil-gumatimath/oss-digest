package com.ossdigest.controller;

import com.ossdigest.service.AuthCodeService;
import com.ossdigest.service.JwtService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthCodeService authCodeService;
    private final JwtService jwtService;

    public AuthController(AuthCodeService authCodeService, JwtService jwtService) {
        this.authCodeService = authCodeService;
        this.jwtService = jwtService;
    }

    @PostMapping("/exchange")
    public ResponseEntity<TokenResponse> exchange(@Valid @RequestBody ExchangeRequest request) {
        var pending = authCodeService.consumeCode(request.code())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid or expired login code"));
        String jwt = jwtService.generateToken(pending.userId(), pending.username());
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new TokenResponse(jwt));
    }

    public record ExchangeRequest(@NotBlank String code) {
    }

    public record TokenResponse(String token) {
    }
}
