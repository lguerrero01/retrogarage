import { Injectable, NgZone } from '@angular/core';
import { Observable } from 'rxjs';
import { online$ } from '../offline/network-state';

/** Si hay conexión real con el servidor, para mostrarlo en pantalla. */
@Injectable({ providedIn: 'root' })
export class NetworkService {
  // network-state corre fuera de Angular: se vuelve a la zona para que la pantalla se actualice.
  readonly online$ = new Observable<boolean>(s => online$.subscribe(on => this.zone.run(() => s.next(on))));

  constructor(private zone: NgZone) {}
}
