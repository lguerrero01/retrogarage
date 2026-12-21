import { bootstrapApplication } from '@angular/platform-browser';
import { Capacitor } from '@capacitor/core';
import { provideRouter, withViewTransitions } from '@angular/router';
import { AppComponent } from './app/app.component';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { routes } from './app/app.routes';

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // Web: guarda la app para abrirla sin internet (y trae lo nuevo de cada deploy).
  // En la tablet la app ya está instalada, no hace falta.
  if (!Capacitor.isNativePlatform()) {
    const precache = () => navigator.serviceWorker.ready.then(r => r.active?.postMessage('precache'));
    precache();
    window.addEventListener('online', precache);
  }
}

bootstrapApplication(AppComponent, {
  providers: [
    provideAnimations(),
    provideRouter(routes, withViewTransitions({ skipInitialTransition: true })),
    provideHttpClient()
  ]
}).catch(err => console.error(err));