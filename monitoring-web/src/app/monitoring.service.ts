import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { forkJoin } from 'rxjs';

export interface Termin {
  id: number;
  predmet: string;
  rok: string;
  tip: 'KOLOKVIJUM' | 'ISPIT';
  pocetak: string;
  kraj: string;
}

// ista imena polja kao u MonitoringService na serveru
export interface Statistika {
  prijavljeno: number;
  preuzelo: number;
  predalo: number;
  prosecnoMinuta: number | null;
}

export interface RedStudenta {
  studentId: number;
  ime: string;
  prezime: string;
  brIndexa: number | null;
  preuzeto: string;
  predato: string | null;
  minuta: number | null;
}

@Injectable({ providedIn: 'root' })
export class MonitoringService {
  private http = inject(HttpClient);

  termini() {
    return this.http.get<Termin[]>('/api/monitoring/termini');
  }

  stanje(terminId: number) {
    return forkJoin({
      statistika: this.http.get<Statistika>(`/api/monitoring/termin/${terminId}/statistika`),
      studenti: this.http.get<RedStudenta[]>(`/api/monitoring/termin/${terminId}`),
    });
  }
}
