import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private auth = inject(AuthService);

  email = signal('');
  lozinka = signal('');
  greska = signal('');
  uToku = signal(false);

  prijava(): void {
    this.greska.set(''); //brisanje prethodne grreska poruke
    this.uToku.set(true); //prijava je u toku
    this.auth.login(this.email().trim(), this.lozinka()).subscribe({
      error: (e: HttpErrorResponse | Error) => {
        this.uToku.set(false);
        if (e instanceof HttpErrorResponse) {
          this.greska.set(
            e.status === 401 ? 'Pogrešan email ili lozinka.' : `Server nije dostupan (${e.status}).`,
          );
        } else {
          this.greska.set(e.message);
        }
      },
    });
  }
}
