import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { map, tap } from 'rxjs';

//odgovor servera
interface LoginResponse {
  token: string; //dokaz da je korisnik autentifikovan
  istice: string;
  uloga: 'STUDENT' | 'NASTAVNIK';
}

const KLJUC = 'monitoring-token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);

  //sessionStorage- prijava ostaje nakon osvezavanja stranice, a brise se zatvaranjem taba
  //token ce da obavesti sablon kada se promeni. cuva se u sessionStorage
  readonly token = signal<string | null>(sessionStorage.getItem(KLJUC));
  //omogucava da uzmemo token

  //vraca observable
  login(email: string, lozinka: string) {
    return this.http.post<LoginResponse>('/api/auth/login', { email, lozinka }).pipe(
      tap((r) => {
        if (r.uloga !== 'NASTAVNIK') {
          throw new Error('Aplikacija je namenjena samo nastavnicima.');
        }
        sessionStorage.setItem(KLJUC, r.token); //cuva token za autentifikaciju korisnika u sessionstorage memoriji browsera
        this.token.set(r.token); //azuriramo signal nakon uspesne prijave
      }),
      map(() => undefined),
    );
  }

  //brise token
  logout(): void {
    sessionStorage.removeItem(KLJUC);
    this.token.set(null);
  }
}
