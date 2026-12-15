import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  protected readonly titleWords = ['Find', 'where', 'the', 'lesson', 'stops', 'making', 'sense.'];

  protected readonly steps = [
    {
      number: '01',
      title: 'Read',
      text: 'Paste a lesson or pick a demo. Mark any word that feels hard.',
    },
    {
      number: '02',
      title: 'Check',
      text: 'Answer one short question per section. A wrong answer is a clue, not a grade.',
    },
    {
      number: '03',
      title: 'Adapt',
      text: 'EduBridge guesses what got in the way (the words, the language, a missing step or too much at once) and shows that part again in another way.',
    },
    {
      number: '04',
      title: 'Track',
      text: 'A new question checks if the barrier is gone. Your barrier map shows what was hard and what you cleared.',
    },
  ];
}
