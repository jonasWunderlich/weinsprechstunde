import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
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
import { panelTopDelta } from '../../util/wine-nav';

/** Abstand zwischen StickyHeader und Panel-Oberkante nach dem Scrollen. */
const SCROLL_GAP_PX = 12;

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
    'alcohol',
    'body',
    'acidity',
    'market_price',
    'pairings',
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
    return (
      grapeList(w).length > 0 ||
      isPresent(w.type) ||
      isPresent(w.quality) ||
      isPresent(w['alcohol']) ||
      isPresent(w['body']) ||
      isPresent(w['acidity'])
    );
  });
  /** Speiseempfehlungen als Liste (Array oder einzelner String). */
  readonly pairingList = computed(() => {
    const v = this.wine()['pairings'];
    if (Array.isArray(v)) return v.map(String);
    return isPresent(v) ? [String(v)] : [];
  });
  /** Alkoholgehalt mit Dezimal-Komma, z. B. „12,5 % vol“. */
  readonly alcoholText = computed(() => {
    const v = this.wine()['alcohol'];
    if (!isPresent(v)) return null;
    const n = Number(v);
    return Number.isFinite(n) ? `${String(n).replace('.', ',')} % vol` : String(v);
  });
  readonly hasPurchase = computed(() => {
    const w = this.wine();
    return isPresent(w.price) || isPresent(w['market_price']);
  });
  readonly hasTasting = computed(() => {
    const w = this.wine();
    return isPresent(w.tasting_date) || isPresent(w.description) || isPresent(w['pairings']);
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

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    const host = this.host;
    // Beim Öffnen die Details oben im Viewport zeigen, direkt unter der sticky Navbar.
    afterNextRender(() => this.scrollToTop());
    // Entfernte Medienelemente können weiterspielen: beim Zerstören explizit pausieren (Req 14.76, 14.77).
    inject(DestroyRef).onDestroy(() => {
      host.nativeElement
        .querySelectorAll<HTMLMediaElement>('audio, video')
        .forEach((m) => m.pause?.());
    });
  }

  onAnimationEnd(e: AnimationEvent): void {
    if (e.target !== e.currentTarget) return;
    this.opening.set(false);
    // Am Seitenende war die Seite während der Öffnungsanimation evtl. noch zu kurz,
    // um das Panel ganz nach oben zu bringen: einmal nachjustieren.
    this.scrollToTop(2);
  }

  /** Scrollt das Panel unter die sticky Navbar; `tolerance` px Abweichung werden ignoriert. */
  private scrollToTop(tolerance = 0): void {
    if (typeof window === 'undefined' || typeof window.scrollBy !== 'function') return;
    const navbar = document.querySelector<HTMLElement>('app-nav .navbar');
    const headerHeight = navbar?.getBoundingClientRect().height ?? 0;
    const top = this.host.nativeElement.getBoundingClientRect().top;
    const delta = panelTopDelta(top, headerHeight, SCROLL_GAP_PX);
    if (Math.abs(delta) <= tolerance) return;
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollBy({ top: delta, behavior: reduced ? 'auto' : 'smooth' });
  }
  onClose(): void {
    this.close.emit();
  }
}
