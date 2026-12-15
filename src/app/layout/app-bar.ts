import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Icon } from '../shared/icon/icon';
import { IconName } from '../shared/icon/icons';
import { currentPath } from './route-path';

interface NavItem {
  label: string;
  path: string;
  icon: IconName;
  /** Paths where this entry is the current one (a sub-screen keeps its parent active). */
  paths: readonly string[];
}

/** The 4 entries of the app (DESIGN.md §5). "Start" belongs to Learn. */
export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Learn', path: '/', icon: 'menu-book', paths: ['/', '/start'] },
  { label: 'Review', path: '/review', icon: 'replay', paths: ['/review', '/words'] },
  { label: 'Insights', path: '/insights', icon: 'lightbulb', paths: ['/insights', '/map'] },
  { label: 'Settings', path: '/settings', icon: 'settings', paths: ['/settings'] },
];

/**
 * Navigation bar: at the bottom on phones (thumb reach), at the top on wide screens.
 * One `<nav>`, 4 entries, icon + label always visible, `aria-current="page"` on the current one.
 */
@Component({
  selector: 'app-bar',
  imports: [RouterLink, Icon],
  templateUrl: './app-bar.html',
  styleUrl: './app-bar.scss',
})
export class AppBar {
  protected readonly items = NAV_ITEMS;
  private readonly path = currentPath(inject(Router));

  protected isCurrent(item: NavItem): boolean {
    return item.paths.includes(this.path());
  }
}
