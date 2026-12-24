import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { authInterceptor } from './auth.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // svaki HTTP zahtev prolazi kroz interceptor koji dodaje JWT token
    provideHttpClient(withInterceptors([authInterceptor])),
  ],
};
