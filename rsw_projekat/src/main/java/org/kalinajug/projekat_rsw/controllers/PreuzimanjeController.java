package org.kalinajug.projekat_rsw.controllers;

import lombok.RequiredArgsConstructor;
import org.kalinajug.projekat_rsw.exceptions.ResourceNotFoundException;
import org.kalinajug.projekat_rsw.model.Termin;
import org.kalinajug.projekat_rsw.repositories.TerminRepo;
import org.kalinajug.projekat_rsw.services.AuthService;


import org.kalinajug.projekat_rsw.services.StudentPreuzimanjeService;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/preuzimanje")
@RequiredArgsConstructor
public class PreuzimanjeController {

    private final StudentPreuzimanjeService preuzimanjeService;

    @GetMapping
    public ResponseEntity<Resource> preuzmiZadatak(@AuthenticationPrincipal Jwt jwt,
                                                   @RequestParam Long terminId, @RequestParam Integer brGrupe)
    {
        Long studentId = ((Number) jwt.getClaim(AuthService.CLAIM_KORISNIK_ID)).longValue();
        StudentPreuzimanjeService.Preuzimanje rezultat = preuzimanjeService.preuzmi(studentId, terminId, brGrupe);

        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + rezultat.naziv() + "\"")
                .header("X-Zadatak-Id", String.valueOf(rezultat.zadatakId()))
                .body(rezultat.file());
    }

    private final TerminRepo terminRepo;

    @GetMapping("/preostalo")
    public Map<String, Long> preostalo(@RequestParam Long terminId) {
        Termin t = terminRepo.findById(terminId).orElseThrow(() -> new ResourceNotFoundException("Termin ne postoji"));
        long s = Duration.between(LocalDateTime.now(), t.getKraj()).toSeconds();
        return Map.of("sekunde", Math.max(0, s));
    }

}