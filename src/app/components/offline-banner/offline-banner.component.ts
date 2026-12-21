import { Component } from '@angular/core';
import { AsyncPipe, NgIf } from '@angular/common';
import { LucideAngularModule, WifiOff } from 'lucide-angular';
import { NetworkService } from '../../services/network.service';

/** Aviso fijo bajo el header mientras no hay internet. */
@Component({
  selector: 'app-offline-banner',
  standalone: true,
  imports: [NgIf, AsyncPipe, LucideAngularModule],
  template: `
    <div *ngIf="(network.online$ | async) === false" role="status"
         class="sticky z-30 flex items-center justify-center gap-2 px-4 py-2 bg-brand-indigo text-white text-sm font-semibold text-center"
         style="top: var(--header-h)">
      <lucide-icon [img]="WifiOff" class="h-4 w-4 shrink-0"></lucide-icon>
      <span>Sin internet: ves lo último que se cargó. Por ahora no se puede guardar nada nuevo.</span>
    </div>
  `
})
export class OfflineBannerComponent {
  WifiOff = WifiOff;
  constructor(public network: NetworkService) {}
}
