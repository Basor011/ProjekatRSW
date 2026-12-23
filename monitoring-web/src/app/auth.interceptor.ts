import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../../../../Downloads/monitoring-web/monitoring-web/src/app/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token();
  const jeLogin = req.url.endsWith('/api/auth/login');

  if (token && !jeLogin) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  }

  return next(req).pipe(
    catchError((greska: HttpErrorResponse) => {
      // istekao ili neispravan token -> nazad na prijavu
      if (greska.status === 401 && !jeLogin) {
        auth.logout();
      }
      return throwError(() => greska);
    }),
  );
};
