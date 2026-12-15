import { Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

/** The current path without query or #fragment (e.g. "/start"), as a signal. */
export function currentPath(router: Router): Signal<string> {
  const path = () => router.url.split(/[?#]/)[0] || '/';
  return toSignal(
    router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(path),
      startWith(path()),
    ),
    { requireSync: true },
  );
}
