import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { sentenceAt, toWordGroups } from './tokenize';
import { WordText } from './word-text';

@Component({
  imports: [WordText],
  template: `<p><app-word-text text="يتبخر الماء، ثم يرتفع إلى الغلاف الجوي." lang="ar" /></p>`,
})
class ArabicHost {}

describe('words of a text', () => {
  it('cuts words (apostrophes, hyphens, Arabic) and keeps the text between them', () => {
    const groups = toWordGroups([{ text: "L'eau d'un by-product, 3/4 !" }, { text: 'water vapour', term: 'water vapour' }]);
    const words = groups.flatMap((g) => g.pieces.filter((p) => p.word).map((p) => p.text));
    expect(words).toEqual(["L'eau", "d'un", 'by-product', '3', '4', 'water', 'vapour']);
    expect(groups.flatMap((g) => g.pieces.map((p) => p.text)).join('')).toBe("L'eau d'un by-product, 3/4 !water vapour");
    // Both words of a key term explain the whole term.
    expect(groups[1].pieces.filter((p) => p.word).map((p) => p.word!.lookup)).toEqual(['water vapour', 'water vapour']);
    expect(groups[1].style).toBe('key');
  });

  it('finds the sentence around a word, in Arabic too', () => {
    const text = 'First idea. The water rises! Last one?';
    expect(sentenceAt(text, text.indexOf('rises'))).toBe('The water rises!');
    const ar = 'يتبخر الماء. ثم يرتفع إلى الغلاف الجوي؟ وبعدها يبرد.';
    expect(sentenceAt(ar, ar.indexOf('يرتفع'))).toBe('ثم يرتفع إلى الغلاف الجوي؟');
  });

  it('in Arabic (RTL), ArrowLeft goes to the NEXT word', async () => {
    const fixture = TestBed.createComponent(ArabicHost);
    await fixture.whenStable();
    const host = (fixture.nativeElement as HTMLElement).querySelector('app-word-text')!;
    expect(host.getAttribute('dir')).toBe('rtl');
    expect(host.getAttribute('lang')).toBe('ar');
    const words = [...host.querySelectorAll<HTMLElement>('.w')];
    document.body.appendChild(fixture.nativeElement);
    words[0].focus();
    words[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(document.activeElement).toBe(words[1]);
    words[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).toBe(words[0]);
  });
});
