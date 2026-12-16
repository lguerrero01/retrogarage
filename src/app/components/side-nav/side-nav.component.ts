import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { map } from 'rxjs/operators';
import { LucideAngularModule, PanelLeftClose, PanelLeftOpen } from 'lucide-angular';
import { AuthService } from '../../services/auth.service';
import { NavGroup, NavItem, groupNavItems, navItemsFor } from '../nav-items';

const COLLAPSED_KEY = 'ui.sidenav.collapsed';

/**
 * Navegación de escritorio (lg+): barra lateral agrupada por área, plegable a solo iconos.
 * En móvil no se muestra; ahí manda el bottom-nav. El shell reserva su ancho con :has().
 */
@Component({
  selector: 'app-side-nav',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, LucideAngularModule],
  template: `
    <nav *ngIf="groups$ | async as groups" aria-label="Módulos" class="side-nav" [class.collapsed]="collapsed">
      <div class="side-nav-scroll">
        <section *ngFor="let g of groups; trackBy: trackGroup" class="side-nav-group" [attr.aria-labelledby]="'nav-g-' + g.id">
          <h2 class="side-nav-heading" [id]="'nav-g-' + g.id">{{ g.label }}</h2>
          <a *ngFor="let it of g.items; trackBy: trackItem"
             [routerLink]="it.route"
             routerLinkActive="active"
             ariaCurrentWhenActive="page"
             [attr.title]="collapsed ? it.label : null"
             class="side-nav-link">
            <lucide-icon [img]="it.icon" class="side-nav-icon"></lucide-icon>
            <span class="side-nav-label">{{ it.label }}</span>
          </a>
        </section>
      </div>

      <button type="button" (click)="toggle()" class="side-nav-link side-nav-toggle"
              [attr.aria-expanded]="!collapsed"
              [attr.title]="collapsed ? 'Expandir menú' : null">
        <lucide-icon [img]="collapsed ? PanelLeftOpen : PanelLeftClose" class="side-nav-icon"></lucide-icon>
        <span class="side-nav-label">Contraer menú</span>
      </button>
    </nav>
  `,
  styles: [`
    :host { display: contents; }

    .side-nav { display: none; }
    @media screen(lg) {
      .side-nav {
        display: flex;
        flex-direction: column;
        position: fixed;
        z-index: 40;
        inset-block: var(--header-h) 0;
        inset-inline-start: 0;
        width: var(--side-nav-w);
        background: white;
        border-inline-end: 1px solid theme('colors.gray.100');
        box-shadow: 1px 0 12px rgb(0 0 0 / 0.03);
      }
    }
    @media screen(lg) and (prefers-reduced-motion: no-preference) {
      .side-nav { transition: width 0.2s ease; }
    }

    .side-nav-scroll {
      flex: 1;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      padding: 1rem 0.75rem;
      display: grid;
      align-content: start;
      gap: 1.25rem;
    }

    .side-nav-group { display: grid; gap: 0.125rem; }

    .side-nav-heading {
      padding: 0 0.75rem 0.375rem;
      font-size: 0.6875rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: theme('colors.gray.500');
      white-space: nowrap;
    }

    .side-nav-link {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 44px;
      padding: 0 0.75rem;
      border-radius: 0.75rem;
      font-size: 0.875rem;
      font-weight: 600;
      color: theme('colors.gray.700');
      white-space: nowrap;
      transition: background-color 0.15s, color 0.15s;
    }
    .side-nav-link:hover { background: color-mix(in oklab, var(--brand-indigo) 7%, transparent); color: var(--brand-indigo); }
    .side-nav-link:focus-visible { outline: 2px solid var(--brand-indigo); outline-offset: 2px; }
    .side-nav-link.active {
      background: color-mix(in oklab, var(--brand-indigo) 12%, transparent);
      color: var(--brand-indigo);
      box-shadow: inset 3px 0 0 var(--brand-indigo);
    }

    .side-nav-icon { width: 1.25rem; height: 1.25rem; flex-shrink: 0; }

    .side-nav-toggle {
      margin: 0.5rem 0.75rem 0.75rem;
      border: 0;
      background: none;
      cursor: pointer;
      color: theme('colors.gray.500');
    }

    /* Plegada: solo iconos; los títulos de sección pasan a un separador. */
    .collapsed .side-nav-label { display: none; }
    .collapsed .side-nav-link { justify-content: center; padding: 0; }
    .collapsed .side-nav-heading {
      font-size: 0;
      padding: 0;
      margin: 0 0.75rem 0.375rem;
      border-top: 1px solid theme('colors.gray.200');
    }
  `]
})
export class SideNavComponent {
  PanelLeftClose = PanelLeftClose;
  PanelLeftOpen = PanelLeftOpen;

  collapsed = localStorage.getItem(COLLAPSED_KEY) === '1';

  /** null = sin barra: con un solo destino (visitante: solo Menú) no hace falta. */
  groups$ = this.auth.authState$.pipe(map(() => {
    const groups = groupNavItems(navItemsFor(this.auth));
    return groups.reduce((n, g) => n + g.items.length, 0) > 1 ? groups : null;
  }));

  constructor(private auth: AuthService) {}

  toggle() {
    this.collapsed = !this.collapsed;
    localStorage.setItem(COLLAPSED_KEY, this.collapsed ? '1' : '0');
  }

  trackGroup = (_: number, g: NavGroup) => g.id;
  trackItem = (_: number, it: NavItem) => it.id;
}
