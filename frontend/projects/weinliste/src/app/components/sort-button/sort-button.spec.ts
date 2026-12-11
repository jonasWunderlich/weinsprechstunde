import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { FilterService, SortOption } from '@weinsprechstunde/shared';
import { SortButtonComponent } from './sort-button';

describe('SortButtonComponent', () => {
  function setup(initial: SortOption) {
    const sortOption = signal<SortOption>(initial);
    const fsMock = {
      sortOption,
      setSortOption: vi.fn((o: SortOption) => sortOption.set(o)),
      restrictSortOptions: vi.fn((allowed: readonly SortOption[]) => {
        if (!allowed.includes(sortOption())) sortOption.set(allowed[0]);
      }),
    };
    TestBed.configureTestingModule({
      imports: [SortButtonComponent],
      providers: [{ provide: FilterService, useValue: fsMock }],
    });
    const fixture = TestBed.createComponent(SortButtonComponent);
    fixture.detectChanges();
    const select = (fixture.nativeElement as HTMLElement).querySelector('select')!;
    return { fixture, fsMock, select };
  }

  it('zeigt beim ersten Rendern die tatsächlich aktive Sortierung (nicht die erste Option)', () => {
    const { select } = setup('tasting_date_asc');
    expect(select.value).toBe('tasting_date_asc');
  });

  it('ersetzt eine hier nicht angebotene Sortierung (z. B. Name aus dem Editor) durch „Neueste zuerst"', () => {
    const { select, fsMock } = setup('name_asc');
    expect(fsMock.sortOption()).toBe('tasting_date_desc');
    expect(select.value).toBe('tasting_date_desc');
  });
});
