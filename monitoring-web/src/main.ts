import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig) //komponenta App sa konfiguracijom
  .catch((err) => console.error(err));

/*
* za proveru mobile interface: f12 -> crtl+shift+m
* */
