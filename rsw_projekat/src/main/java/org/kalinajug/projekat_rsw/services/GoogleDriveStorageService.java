package org.kalinajug.projekat_rsw.services;

import com.google.api.client.googleapis.javanet.GoogleNetHttpTransport;
import com.google.api.client.http.InputStreamContent;
import com.google.api.client.json.gson.GsonFactory;
import com.google.api.services.drive.Drive;
import com.google.api.services.drive.DriveScopes;
import com.google.api.services.drive.model.File;
import com.google.auth.http.HttpCredentialsAdapter;
import com.google.auth.oauth2.GoogleCredentials;
import org.kalinajug.projekat_rsw.config.StorageProperties;
import org.kalinajug.projekat_rsw.exceptions.BadRequestException;
import org.kalinajug.projekat_rsw.exceptions.ResourceNotFoundException;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.security.GeneralSecurityException;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
@ConditionalOnProperty(prefix = "app.storage.gdrive", name = "enabled", havingValue = "true")
public class GoogleDriveStorageService {

    private final Drive drive;
    private final String rootFolderId;
    private final Map<String, String> folderCache = new ConcurrentHashMap<>();

    public GoogleDriveStorageService(StorageProperties props) throws IOException, GeneralSecurityException {
        var gd = props.gdrive();
        if (gd == null || gd.credentialsPath() == null || gd.credentialsPath().isBlank()) {
            throw new IllegalStateException("Nedostaje app.storage.gdrive.credentials-path");
        }
        if (gd.rootFolderId() == null || gd.rootFolderId().isBlank()) {
            throw new IllegalStateException("Nedostaje app.storage.gdrive.root-folder-id");
        }

        GoogleCredentials credentials = GoogleCredentials
                .fromStream(new FileInputStream(gd.credentialsPath()))
                .createScoped(Collections.singletonList(DriveScopes.DRIVE_FILE));

        var httpTransport = GoogleNetHttpTransport.newTrustedTransport();
        this.drive = new Drive.Builder(
                httpTransport,
                GsonFactory.getDefaultInstance(),
                new HttpCredentialsAdapter(credentials)
        )
                .setApplicationName(gd.applicationName() != null ? gd.applicationName() : "VimKod")
                .build();

        this.rootFolderId = gd.rootFolderId();
    }

    public String save(MultipartFile file, String podfolder) throws IOException {
        if (file == null || file.isEmpty()) throw new BadRequestException("Fajl je prazan.");

        String og = StringUtils.cleanPath(Objects.requireNonNull(file.getOriginalFilename()));
        if (!og.toLowerCase().endsWith(".zip")) {
            throw new BadRequestException("Dozvoljeni su samo zipovani folderi.");
        }

        String parentId = ensureFolderPath(podfolder);
        String fileName = UUID.randomUUID() + ".zip";

        File metadata = new File()
                .setName(fileName)
                .setParents(List.of(parentId));

        try (InputStream in = file.getInputStream()) {
            InputStreamContent mediaContent = new InputStreamContent("application/zip", in);
            File uploaded = drive.files().create(metadata, mediaContent)
                    .setSupportsAllDrives(true)
                    .setFields("id")
                    .execute();
            return uploaded.getId();
        } catch (IOException e) {
            throw new UncheckedIOException("Greška pri slanju fajla na Google Drive.", e);
        }
    }

    public Resource load(String fileId) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            drive.files().get(fileId)
                    .setSupportsAllDrives(true)
                    .executeMediaAndDownloadTo(out);
            return new InputStreamResource(new java.io.ByteArrayInputStream(out.toByteArray()));
        } catch (IOException e) {
            throw new ResourceNotFoundException("Fajl ne postoji na Google Drive-u.");
        }
    }

    public void delete(String fileId) {
        if (fileId == null || fileId.isBlank()) return;
        try {
            drive.files().delete(fileId)
                    .setSupportsAllDrives(true)
                    .execute();
        } catch (IOException ignored) {
        }
    }

    private String ensureFolderPath(String podfolder) throws IOException {
        if (podfolder == null || podfolder.isBlank()) return rootFolderId;

        String normalized = podfolder.replace('\\', '/');
        if (normalized.contains("..")) throw new BadRequestException("Neispravna putanja.");

        String currentParent = rootFolderId;
        String cacheKey = rootFolderId;

        for (String part : normalized.split("/")) {
            if (part.isBlank()) continue;
            cacheKey = cacheKey + "/" + part;
            String cached = folderCache.get(cacheKey);
            if (cached != null) {
                currentParent = cached;
                continue;
            }

            String existingId = findFolder(currentParent, part);
            if (existingId == null) {
                File folderMeta = new File()
                        .setName(part)
                        .setMimeType("application/vnd.google-apps.folder")
                        .setParents(List.of(currentParent));
                File created = drive.files().create(folderMeta)
                        .setSupportsAllDrives(true)
                        .setFields("id")
                        .execute();
                existingId = created.getId();
            }
            folderCache.put(cacheKey, existingId);
            currentParent = existingId;
        }
        return currentParent;
    }

    private String findFolder(String parentId, String name) throws IOException {
        String safeName = name.replace("'", "\\'");
        String q = String.format(
                "'%s' in parents and name = '%s' and mimeType = 'application/vnd.google-apps.folder' and trashed = false",
                parentId, safeName
        );
        var res = drive.files().list()
                .setQ(q)
                .setSupportsAllDrives(true)
                .setIncludeItemsFromAllDrives(true)
                .setFields("files(id)")
                .execute();
        List<File> files = res.getFiles();
        return (files == null || files.isEmpty()) ? null : files.get(0).getId();
    }
}