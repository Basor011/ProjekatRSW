package org.kalinajug.projekat_rsw.services;

import lombok.RequiredArgsConstructor;
import org.kalinajug.projekat_rsw.exceptions.ConflictException;
import org.kalinajug.projekat_rsw.model.PredatiZadatak;
import org.kalinajug.projekat_rsw.model.Termin;
import org.kalinajug.projekat_rsw.repositories.PredatiZadatakRepo;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class PredajaService {
    private final PredatiZadatakRepo predatiRepo;
    private final FileStorageService fileStorageService;
    private final ObjectProvider<GoogleDriveStorageService> googleDriveStorageServiceProvider;

    @Transactional
    public PredatiZadatak predaj(Long studentId, Long zadatakId, MultipartFile resenje) throws IOException {
        PredatiZadatak p = predatiRepo
                .findByStudentIdAndZadatakZaIzraduId(studentId, zadatakId)
                .orElseThrow(() -> new ConflictException("Zadatak nije preuzet"));

        Termin termin = p.getZadatakZaIzradu().getGrupa().getTermin();
        if (LocalDateTime.now().isAfter(termin.getKraj())) {
            throw new ConflictException("Termin je istekao");
        }

        GoogleDriveStorageService drive = googleDriveStorageServiceProvider.getIfAvailable();
        String podfolder = "resenja/zadatak-" + zadatakId + "/student-" + studentId;

        String stara = p.getResenjePath();
        String nova = (drive != null)
                ? drive.save(resenje, podfolder)
                : fileStorageService.save(resenje, podfolder);

        p.setResenjePath(nova);
        p.setVremePredaje(LocalDateTime.now());

        PredatiZadatak sacuvan;
        try {
            sacuvan = predatiRepo.save(p);
        } catch (RuntimeException ex) {
            deleteRef(drive, nova);
            throw ex;
        }

        if (stara != null && !stara.isBlank()) {
            deleteRef(drive, stara);
        }
        return sacuvan;
    }

    private void deleteRef(GoogleDriveStorageService drive, String ref) {
        if (isLocalPath(ref)) {
            fileStorageService.delete(ref);
        } else if (drive != null) {
            drive.delete(ref);
        } else {
            fileStorageService.delete(ref);
        }
    }

    private boolean isLocalPath(String ref) {
        return ref.contains("/") || ref.contains("\\");
    }
}