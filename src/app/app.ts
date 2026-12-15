import { Component, DestroyRef, ElementRef, inject, viewChild } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ReadingSettingsService } from './core/reading-settings.service';
import { ThemeService } from './core/theme.service';
import { SiteFooter } from './layout/site-footer';
import { SiteHeader } from './layout/site-header';

@Component({
  imports: [RouterOutlet, SiteHeader, SiteFooter],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  constructor() {
    // Apply the saved / system theme and the reading settings as soon as the app starts.
    inject(ThemeService);
    inject(ReadingSettingsService);

    // After each page change (not the first load), move focus to the new page so screen readers
    // announce it: the #fragment target if there is one, else the page <h1>.
    const router = inject(Router);
    let firstNavigation = true;
    const subscription = router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      if (firstNavigation) {
        firstNavigation = false;
        return;
      }
      setTimeout(() => this.focusPage(router.parseUrl(router.url).fragment));
    });
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  }

  /** The skip link focuses <main> directly (a plain #main href would break with <base href="/">). */
  protected skipToMain(event: Event, main: HTMLElement): void {
    event.preventDefault();
    main.focus();
    main.scrollIntoView?.(); // not available in every test DOM
  }

  private focusPage(fragment: string | null): void {
    const main = this.main().nativeElement;
    const target =
      (fragment ? main.querySelector<HTMLElement>(`[id="${CSS.escape(fragment)}"]`) : null) ??
      main.querySelector<HTMLElement>('h1');
    if (target) {
      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1');
      }
      target.focus({ preventScroll: Boolean(fragment) === false });
    }
  }
}
