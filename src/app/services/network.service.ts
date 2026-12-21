import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

/** Si el equipo tiene red, según el navegador (eventos online/offline). */
@Injectable({ providedIn: 'root' })
export class NetworkService {
  readonly online$ = new BehaviorSubject<boolean>(navigator.onLine);

  constructor() {
    window.addEventListener('online', () => this.online$.next(true));
    window.addEventListener('offline', () => this.online$.next(false));
  }
}
