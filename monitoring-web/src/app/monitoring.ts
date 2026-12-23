import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, filter, switchMap, timer } from 'rxjs';
import { AuthService } from '../../../../Downloads/monitoring-web/monitoring-web/src/app/auth.service';
import { MonitoringService, RedStudenta, Statistika, Termin } from '../../../../Downloads/monitoring-web/monitoring-web/src/app/monitoring.service';

const OSVEZAVANJE_MS = 5000;

type Filter = 'svi' | 'uIzradi' | 'predali';

@Component({
  selector: 'app-monitoring',
  imports: [DatePipe, DecimalPipe],
  templateUrl: './monitoring.html',
})
export class Monitoring {
  private api = inject(MonitoringService);
  auth = inject(AuthService);

  termini = signal<Termin[]>([]);
  terminId = signal<number | null>(null);
  statistika = signal<Statistika | null>(null);
  studenti = signal<RedStudenta[]>([]);
  filter = signal<Filter>('svi');
  osvezeno = signal<Date | null>(null);
  greska = signal('');
  sada = signal(Date.now());

  termin = computed(() => this.termini().find((t) => t.id === this.terminId()) ?? null);

  stanjeTermina = computed(() => {
    const t = this.termin();
    if (!t) return '';
    if (this.sada() < Date.parse(t.pocetak)) return 'Nije počeo';
    const ostalo = Math.ceil((Date.parse(t.kraj) - this.sada()) / 60000);
    return ostalo > 0 ? `U toku, još ${ostalo} min` : 'Završen';
  });

  zavrsen = computed(() => this.stanjeTermina() === 'Završen');

  prikazani = computed(() =>
    this.studenti()
      .filter((s) => {
        if (this.filter() === 'uIzradi') return !s.predato;
        if (this.filter() === 'predali') return !!s.predato;
        return true;
      })
      .sort((a, b) => a.prezime.localeCompare(b.prezime, 'sr')),
  );

  constructor() {
    this.ucitajTermine();

    // Polling: kad se promeni termin, switchMap gasi stari tajmer i pokrece novi.
    // exhaustMap ne salje novi zahtev dok prethodni nije zavrsen.
    toObservable(this.terminId)
      .pipe(
        filter((id): id is number => id !== null),
        switchMap((id) =>
          timer(0, OSVEZAVANJE_MS).pipe(
            exhaustMap(() => {
              this.sada.set(Date.now());
              return this.api.stanje(id).pipe(
                catchError((e) => {
                  this.greska.set(
                    e.status === 403
                      ? 'Nemate pravo pristupa.'
                      : 'Osvežavanje nije uspelo, pokušavam ponovo…',
                  );
                  return EMPTY; // greska ne prekida tajmer
                }),
              );
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ statistika, studenti }) => {
        this.statistika.set(statistika);
        this.studenti.set(studenti);
        this.osvezeno.set(new Date());
        this.greska.set('');
      });
  }

  ucitajTermine(): void {
    this.greska.set('');
    this.api.termini().subscribe({
      next: (lista) => {
        this.termini.set(lista);
        // podrazumevano biramo termin koji je u toku
        const sada = Date.now();
        const aktivan = lista.find((t) => Date.parse(t.pocetak) <= sada && sada <= Date.parse(t.kraj));
        const izabran = aktivan ?? lista[0];
        if (izabran) this.izaberi(izabran.id);
      },
      error: (e) => this.greska.set(`Termini nisu učitani (greška ${e.status}).`),
    });
  }

  izaberi(id: number): void {
    this.statistika.set(null);
    this.studenti.set([]);
    this.osvezeno.set(null);
    this.terminId.set(id);
  }
}
