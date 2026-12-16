import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppUpdateService } from '../core/app-update.service';
import { ConnectivityService } from '../core/connectivity.service';
import { Icon } from '../shared/icon/icon';

/**
 * Offline mode (PLAN-OFFLINE, DESIGN.md « Bandeau de connexion »): one calm line under the bar.
 * The `role="status"` region is always in the page (a live region must exist before its text
 * changes), so a screen reader says each change once. Nothing here asks the student to act.
 */
@Component({
  selector: 'app-connection-banner',
  imports: [RouterLink, Icon],
  templateUrl: './connection-banner.html',
  styleUrl: './connection-banner.scss',
})
export class ConnectionBanner {
  protected readonly connection = inject(ConnectivityService);
  protected readonly update = inject(AppUpdateService);
}
