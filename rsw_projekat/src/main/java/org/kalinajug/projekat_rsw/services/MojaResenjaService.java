package org.kalinajug.projekat_rsw.services;

import lombok.RequiredArgsConstructor;
import org.kalinajug.projekat_rsw.exceptions.ResourceNotFoundException;
import org.kalinajug.projekat_rsw.model.PredatiZadatak;
import org.kalinajug.projekat_rsw.repositories.PredatiZadatakRepo;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class MojaResenjaService {
    private final PredatiZadatakRepo predatiRepo;
    private final FileStorageService storage;

    public record MojeResenje(Long predatiId, String predmet, String rok, String zadatak,
                              LocalDateTime vremePredaje, Double poeni) {}

    @Transactional(readOnly = true)
    public List<MojeResenje> svaMoja(Long studentId) {
        return predatiRepo.findByStudentIdAndVremePredajeIsNotNullOrderByVremePredajeDesc(studentId)
                .stream().map(p -> {
                    var z = p.getZadatakZaIzradu();
                    var rok = z.getGrupa().getTermin().getRok();
                    return new MojeResenje(p.getId(), rok.getPredmet().getNaziv(), rok.getNaziv(),
                            z.getNaziv(), p.getVremePredaje(), p.getPoeni());
                }).toList();
    }

    @Transactional(readOnly = true)
    public Resource fajl(Long predatiId, Long studentId) {
        PredatiZadatak p = predatiRepo.findByIdAndStudentId(predatiId, studentId)
                .filter(r -> r.getResenjePath() != null)
                .orElseThrow(() -> new ResourceNotFoundException("Resenje ne postoji"));
        return storage.load(p.getResenjePath());
    }
}