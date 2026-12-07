import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { LabelWizardComponent } from './label-wizard';
import { LabelWizardService, WizardResult } from '../../label-wizard.service';
import { EditorStateService } from '../../../services/editor-state.service';
import { FileSystemAccessService } from '../../../services/file-system-access.service';
import { FromImageService } from '../../../services/from-image.service';
import { ArchiveService } from '../../../services/archive.service';

describe('LabelWizardComponent – Prüf-Checkbox (Req 8.4, 13.2, 13.4)', () => {
  it('„Erkennungen übernehmen“ erst nach „Ich habe die Liste geprüft“', async () => {
    TestBed.configureTestingModule({
      imports: [LabelWizardComponent],
      providers: [
        { provide: EditorStateService, useValue: { refresh: async () => undefined, entries: () => [], images: () => [] } },
        {
          provide: FileSystemAccessService,
          useValue: { createThumbnail: () => new Promise(() => undefined), readFile: async () => new Blob() },
        },
        { provide: FromImageService, useValue: {} },
        { provide: ArchiveService, useValue: {} },
      ],
    });
    const wizard = TestBed.inject(LabelWizardService);
    const applySpy = vi.spyOn(wizard, 'apply').mockResolvedValue();
    const fixture = TestBed.createComponent(LabelWizardComponent);
    wizard.isOpen.set(true);
    wizard.step.set('ergebnis');
    const r: WizardResult = {
      item: { id: 'a', image: { name: 'a.jpg', path: 'a.jpg', dirSegments: [], date: 0, dateSource: 'lastModified', assigned: false }, entry: null, rotation: 0, crop: null },
      status: 'fertig',
      recognition: { verdict: 'wahrscheinlich', label: { name: 'X' }, sure: [], candidates: [], matched: null, stages: [], notes: [] },
      error: null,
      chosen: null,
      edits: {},
      checked: true,
    };
    wizard.results.set([r]);
    fixture.detectChanges();
    await fixture.whenStable();

    const el: HTMLElement = fixture.nativeElement;
    const button = el.querySelector<HTMLButtonElement>('[data-testid="wizard-apply"]')!;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Erkennungen übernehmen');

    const review = el.querySelector<HTMLInputElement>('[data-testid="wizard-reviewed"]')!;
    review.checked = true;
    review.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(button.disabled).toBe(false);
    button.click();
    await fixture.whenStable();
    expect(applySpy).toHaveBeenCalledTimes(1);

    // Jeder Ergebnis-Haken hat einen zugänglichen Namen (Req 13.4).
    const check = el.querySelector<HTMLInputElement>('.wiz__check input')!;
    expect(check.getAttribute('aria-label')).toBe('Übernehmen: a.jpg');
  });
});
