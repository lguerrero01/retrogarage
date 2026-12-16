import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { LucideAngularModule, ChefHat, LogOut, User } from 'lucide-angular';
import { AuthService } from '../../services/auth.service';
import { NotificationPanelComponent } from '../notification-panel/notification-panel.component';
import { ConnectionStatusComponent } from '../connection-status/connection-status.component';
import { User as UserType } from '../../models/types';
import { SUBSET_MATCH } from '../nav-items';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, NotificationPanelComponent, ConnectionStatusComponent],
  templateUrl: './header.component.html',
})
export class HeaderComponent implements OnInit, OnDestroy {
  ChefHat = ChefHat;
  LogOut = LogOut;
  User = User;

  isAuthenticated = false;
  currentUser: UserType | null = null;

  private subs: Subscription[] = [];

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit() {
    this.subs.push(
      this.authService.authState$.subscribe(authState => {
        this.isAuthenticated = authState.isAuthenticated;
        this.currentUser = authState.user;
      })
    );
  }

  ngOnDestroy() {
    this.subs.forEach(s => s.unsubscribe());
  }

  get isKitchen(): boolean {
    return this.router.isActive('/kitchen', SUBSET_MATCH);
  }

  logout() {
    this.authService.logout();
    this.router.navigate(['/menu']);
  }

  showLogin() {
    this.authService.requestLogin();
  }
}
