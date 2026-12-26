import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

//automatski dodaje token za autentifikaciju u http zahteve
//req je http zahtev; next je funkcija koja prosledjuje zahtev sl inter i dalje kroz http sistem
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token(); //uzima vrednost signala

  const jeLogin = req.url.endsWith('/api/auth/login');

  if (token && !jeLogin) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
    //stavljamo token u header; moramo da kloniramo zato sto su http zahtevi immutable
  }

  //prosledjujemo dalje zahtev
  return next(req).pipe(
    catchError((greska: HttpErrorResponse) => {
      //istekao ili neispravan token -> nazad na prijavu
      if (greska.status === 401 && !jeLogin) {
        auth.logout();
      }
      return throwError(() => greska);
    }),
  );
};
