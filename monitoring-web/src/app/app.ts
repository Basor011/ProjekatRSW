import { Component, inject } from '@angular/core';
import { AuthService } from './auth.service';
import { Login } from './login';
import { Monitoring } from './monitoring';

@Component({
  selector: 'app-root',
  imports: [Login, Monitoring],
  templateUrl: './app.html',
})
export class App {
  auth = inject(AuthService);
}
