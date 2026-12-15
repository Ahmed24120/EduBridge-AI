import { Component } from '@angular/core';

@Component({
  selector: 'app-site-footer',
  template: `
    <footer class="page-container site-footer">
      <div class="glass-surface site-footer__inner">
        <p class="text-label-lg">Built by students for Ryze Hacks 2026</p>
        <p class="text-label-sm">Read · Check · Adapt · Re-check · Barrier map</p>
      </div>
    </footer>
  `,
  styles: `
    .site-footer {
      padding-block: var(--space-section) var(--space-5);
    }

    .site-footer__inner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-lg);
      color: var(--on-surface);
    }
  `,
})
export class SiteFooter {}
