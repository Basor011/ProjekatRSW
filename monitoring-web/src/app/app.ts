import { Component, inject } from '@angular/core';
import { AuthService } from './auth.service';
import { Login } from './login';
import { Monitoring } from './monitoring';

@Component({
  selector: 'app-root', //selektor u app komponenti u index.html
  imports: [Login, Monitoring], //komponente iz login.ts i monitoring.ts
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  auth = inject(AuthService); //injectuje authservice u app DI
}
