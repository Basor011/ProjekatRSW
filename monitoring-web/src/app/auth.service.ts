import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { map, tap } from 'rxjs';

interface LoginResponse {
  token: string;
  istice: string;
  uloga: 'STUDENT' | 'NASTAVNIK';
}

const KLJUC = 'monitoring-token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);

  // sessionStorage: prijava prezivi osvezavanje stranice, a brise se zatvaranjem taba
  readonly token = signal<string | null>(sessionStorage.getItem(KLJUC));

  login(email: string, lozinka: string) {
    return this.http.post<LoginResponse>('/api/auth/login', { email, lozinka }).pipe(
      tap((r) => {
        if (r.uloga !== 'NASTAVNIK') {
          throw new Error('Aplikacija je namenjena samo nastavnicima.');
        }
        sessionStorage.setItem(KLJUC, r.token);
        this.token.set(r.token);
      }),
      map(() => undefined),
    );
  }

  logout(): void {
    sessionStorage.removeItem(KLJUC);
    this.token.set(null);
  }
}
