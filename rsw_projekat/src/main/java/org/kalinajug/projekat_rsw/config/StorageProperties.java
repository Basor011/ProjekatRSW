package org.kalinajug.projekat_rsw.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.storage")
public record StorageProperties(
        String root,
        GDrive gdrive
) {
    public record GDrive(
            boolean enabled,
            String credentialsPath, // putanja do Service Account JSON fajla
            String rootFolderId,  // ID foldera u Drive-u (ili Shared Drive-u)
            String applicationName
    ) {}
}