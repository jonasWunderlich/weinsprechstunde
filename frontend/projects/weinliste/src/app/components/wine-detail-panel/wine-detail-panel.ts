import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  formatPrice,
  grapeList,
  humanizeKey,
  isPresent,
  mediaSrc,
  Wine,
} from '@weinsprechstunde/shared';
import { RatingCircleComponent } from '../rating-circle/rating-circle';

@Component({
  selector: 'app-wine-detail-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RatingCircleComponent],
  templateUrl: './wine-detail-panel.html',
  styleUrl: './wine-detail-panel.scss',
})
export class WineDetailPanelComponent {
  readonly wine = input.required<Wine>();
  readonly panelId = input.required<string>();
  readonly titleId = input.required<string>();
  readonly close = output<void>();

  /** Bild nicht ladbar: Bildbereich entfällt (Req 14.25). */
  readonly imageFailed = signal(false);
  /** Öffnungsanimation läuft; wird bei animationend entfernt. */
  readonly opening = signal(true);

  private static readonly KNOWN = new Set([
    'name',
    'producer',
    'year',
    'rating',
    'country',
    'origin',
    'grape',
    'type',
    'quality',
    'tasting_date',
    'description',
    'price',
    'image',
    'audio',
    'video',
  ]);

  readonly extraEntries = computed(() =>
    Object.entries(this.wine())
      .filter(([k, v]) => !WineDetailPanelComponent.KNOWN.has(k) && isPresent(v))
      .map(([key, value]) => ({ key, label: humanizeKey(key), value: String(value) })),
  );

  readonly isPresent = isPresent;
  readonly grapeList = grapeList;
  readonly mediaSrc = mediaSrc;
  readonly formatPrice = formatPrice;

  readonly hasOrigin = computed(() => {
    const w = this.wine();
    return isPresent(w.country) || isPresent(w.origin);
  });
  readonly hasProfile = computed(() => {
    const w = this.wine();
    return grapeList(w).length > 0 || isPresent(w.type) || isPresent(w.quality);
  });
  readonly hasTasting = computed(() => {
    const w = this.wine();
    return isPresent(w.tasting_date) || isPresent(w.description);
  });
  readonly qualityList = computed(() => {
    const w = this.wine();
    return Array.isArray(w.quality) ? w.quality : isPresent(w.quality) ? [String(w.quality)] : [];
  });
  readonly hasImage = computed(() => mediaSrc(this.wine().image) !== null && !this.imageFailed());
  readonly hasMedia = computed(() => {
    const w = this.wine();
    return (
      this.hasImage() || mediaSrc(w.audio, 'audio') !== null || mediaSrc(w.video, 'video') !== null
    );
  });

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    // Entfernte Medienelemente können weiterspielen: beim Zerstören explizit pausieren (Req 14.76, 14.77).
    inject(DestroyRef).onDestroy(() => {
      host.nativeElement
        .querySelectorAll<HTMLMediaElement>('audio, video')
        .forEach((m) => m.pause?.());
    });
  }

  onAnimationEnd(e: AnimationEvent): void {
    if (e.target === e.currentTarget) this.opening.set(false);
  }
  onClose(): void {
    this.close.emit();
  }
}
