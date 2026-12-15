import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** /words: the words the student looked up while reading (filled in step 28). */
@Component({
  selector: 'app-words-page',
  imports: [RouterLink],
  template: `
    <div class="page">
      <header class="page-header">
        <h1 id="words-title" class="text-headline-lg" tabindex="-1">Words</h1>
        <p class="text-body-lg">The words you look up while you read.</p>
      </header>

      <section class="card" aria-labelledby="words-title">
        <div class="empty-state">
          <p class="text-body-lg">
            The words you look up while you read will be kept here, so you can come back to them.
          </p>
          <a routerLink="/" class="btn skeuo-amber">Back to Learn</a>
        </div>
      </section>
    </div>
  `,
})
export class WordsPage {}
