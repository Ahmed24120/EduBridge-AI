import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** /words: the words the student looked up while reading (filled in step 28). */
@Component({
  selector: 'app-words-page',
  imports: [RouterLink],
  template: `
    <section class="reading-surface words" aria-labelledby="words-title">
      <h1 id="words-title" class="text-headline-lg" tabindex="-1">Words</h1>
      <p class="text-body-lg">
        The words you look up while you read will be kept here, so you can come back to them.
      </p>
      <a routerLink="/start" class="btn skeuo-amber words__action">Start a lesson</a>
    </section>
  `,
  styles: `
    .words {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      max-width: var(--page-max);
      margin-inline: auto;
      padding: var(--space-4);

      @media (min-width: 768px) {
        padding: var(--space-5);
      }

      h1:focus {
        outline: none;
      }
    }

    .words__action {
      align-self: flex-start;
    }
  `,
})
export class WordsPage {}
