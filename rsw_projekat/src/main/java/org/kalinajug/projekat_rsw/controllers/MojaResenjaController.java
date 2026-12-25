package org.kalinajug.projekat_rsw.controllers;

import lombok.RequiredArgsConstructor;
import org.kalinajug.projekat_rsw.controllers.response.KomentarResponse;
import org.kalinajug.projekat_rsw.controllers.response.PredatiZadatakResponse;
import org.kalinajug.projekat_rsw.services.AuthService;
import org.kalinajug.projekat_rsw.services.MojaResenjaService;
import org.kalinajug.projekat_rsw.services.OcenjivanjeService;
import org.kalinajug.projekat_rsw.utils.Converters;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/moja-resenja")
@RequiredArgsConstructor
public class MojaResenjaController {
    private final OcenjivanjeService service;
    private final MojaResenjaService mojaService;

    private static Long studentId(Jwt jwt) {
        return ((Number) jwt.getClaim(AuthService.CLAIM_KORISNIK_ID)).longValue();
    }

    @GetMapping
    public List<MojaResenjaService.MojeResenje> sva(@AuthenticationPrincipal Jwt jwt) {
        return mojaService.svaMoja(studentId(jwt));
    }

    @GetMapping("/{predatiId}")
    public PredatiZadatakResponse moje(@AuthenticationPrincipal Jwt jwt, @PathVariable Long predatiId) {
        return Converters.toPredatiZadatakResponse(service.findMoje(predatiId, studentId(jwt)));
    }

    @GetMapping("/{predatiId}/preuzmi")
    public ResponseEntity<Resource> preuzmi(@AuthenticationPrincipal Jwt jwt, @PathVariable Long predatiId) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(mojaService.fajl(predatiId, studentId(jwt)));
    }

    @GetMapping("/{predatiId}/komentari")
    public List<KomentarResponse> komentari(@AuthenticationPrincipal Jwt jwt, @PathVariable Long predatiId) {
        return Converters.toList(service.findKomentarByStudentAndZadatak(predatiId, studentId(jwt)),
                Converters::toKomentarResponse);
    }
}