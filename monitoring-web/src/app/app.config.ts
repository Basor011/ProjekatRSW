import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { authInterceptor } from './auth.interceptor';

//konfigurise App, providere
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),//hvata greske koje nisu uhvacene
    provideHttpClient(withInterceptors([authInterceptor])), //svaki HTTP zahtev prolazi kroz interceptor koji dodaje JWT token
  ],
};
