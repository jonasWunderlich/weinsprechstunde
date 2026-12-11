import {
  AnimationCallbackEvent,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  viewChild,
  output,
  signal,
  untracked,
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

export type WineTone = 'red' | 'white' | 'rose' | 'sparkling' | 'sweet' | 'neutral';

/** Ordnet einen freien Weintyp-Text einem Farbton zu; Unbekanntes wird neutral. */
export function wineTone(type: unknown): WineTone {
  if (!isPresent(type)) return 'neutral';
  const t = String(type).toLowerCase();
  if (/ros[ée]|blanc de noir|weißherbst|weissherbst/.test(t)) return 'rose';
  if (/schaum|sekt|spark|champagn|cr[ée]mant|prosecco|cava|perl/.test(t)) return 'sparkling';
  if (/süß|suess|süss|likör|dessert|sweet|auslese|eiswein/.test(t)) return 'sweet';
  if (/rot|red|rouge|rosso|tinto/.test(t)) return 'red';
  if (/weiß|weiss|white|blanc|bianco|blanco/.test(t)) return 'white';
  return 'neutral';
}

/** Abstand zwischen StickyHeader und Panel-Oberkante nach dem Scrollen. */
const SCROLL_GAP_PX = 12;
/** Dauer der Höhenanpassung beim Weiterschalten und des Zuklappens. */
const RESIZE_MS = 260;
const COLLAPSE_MS = 220;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Leave-Animation für das Panel (`(animate.leave)` in Grid und Liste): klappt die volle
 * Höhe zu und blendet aus. Ohne Web Animations API oder bei reduzierter Bewegung sofort.
 */
export function collapsePanel(event: AnimationCallbackEvent): void {
  const el = event.target as HTMLElement;
  if (typeof el.animate !== 'function' || prefersReducedMotion()) {
    event.animationComplete();
    return;
  }
  const h = el.getBoundingClientRect().height;
  el.style.overflow = 'hidden';
  el.style.pointerEvents = 'none';
  const done = (): void => event.animationComplete();
  el.animate(
    [
      { height: `${h}px`, opacity: 1 },
      { height: '0px', opacity: 0 },
    ],
    { duration: COLLAPSE_MS, easing: 'ease-in' },
  ).finished.then(done, done);
}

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
  /** Vorherigen bzw. nächsten Wein öffnen (Blätter-Buttons für Touch-Geräte). */
  readonly prev = output<void>();
  readonly next = output<void>();

  /**
   * Bild des zuvor gezeigten Weins: liegt beim Weiterschalten kurz über dem neuen Bild
   * und blendet aus, sobald das neue geladen ist (`prevFading`).
   */
  readonly prevImage = signal<string | null>(null);
  readonly prevFading = signal(false);
  /** Zuletzt dargestellter Wein; das Panel bleibt beim Weiterschalten dieselbe Instanz. */
  private shownWine: Wine | null = null;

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
  /** Verkostungsgruppe nur für Datum und Speiseempfehlung; die Beschreibung steht als Zitat darüber. */
  readonly hasTastingMeta = computed(() => {
    const w = this.wine();
    return isPresent(w.tasting_date) || isPresent(w['pairings']);
  });
  /** Farbton der Medienleiste, abgeleitet aus dem Weintyp (z. B. „Rotwein“ → red). */
  readonly tone = computed(() => wineTone(this.wine().type));
  readonly qualityList = computed(() => {
    const w = this.wine();
    return Array.isArray(w.quality) ? w.quality : isPresent(w.quality) ? [String(w.quality)] : [];
  });
  /** Video-URL oder null; das Video wird nicht inline, sondern im Overlay abgespielt. */
  readonly videoSrc = computed(() => mediaSrc(this.wine().video, 'video'));
  /** Video-Overlay offen; das video-Element existiert nur solange. */
  readonly videoOpen = signal(false);
  private readonly videoDialog = viewChild<ElementRef<HTMLDialogElement>>('videoDialog');

  readonly hasImage = computed(() => mediaSrc(this.wine().image) !== null && !this.imageFailed());
  readonly hasMedia = computed(() => {
    const w = this.wine();
    return (
      this.hasImage() || mediaSrc(w.audio, 'audio') !== null || mediaSrc(w.video, 'video') !== null
    );
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly injector = inject(Injector);

  constructor() {
    const host = this.host;
    // Beim Öffnen die Details oben im Viewport zeigen, direkt unter der sticky Navbar.
    afterNextRender(() => this.scrollToTop());
    // Weiterschalten auf einen anderen Wein: nur der Höhenunterschied wird animiert,
    // das alte Bild blendet über das neue aus. Das Effect läuft vor dem Neuzeichnen
    // des Templates, die Messung zeigt also noch den alten Wein.
    effect(() => {
      const w = this.wine();
      untracked(() => this.onWineChange(w));
    });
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
  private onWineChange(w: Wine): void {
    const before = this.shownWine;
    this.shownWine = w;
    if (before === null || before === w) return;

    const el = this.host.nativeElement;
    const fromHeight = el.getBoundingClientRect().height;
    const oldImg = el.querySelector<HTMLImageElement>('img.d-image:not(.d-image-prev)');
    const oldSrc = oldImg ? oldImg.currentSrc || oldImg.getAttribute('src') : null;
    const motion = !prefersReducedMotion();

    this.imageFailed.set(false);
    if (this.videoOpen()) this.closeVideo();
    this.prevFading.set(false);
    this.prevImage.set(motion ? oldSrc : null);

    afterNextRender(
      () => {
        // Neuer Wein ohne Bild: nichts zu laden, sofort ausblenden.
        if (!this.hasImage()) this.prevFading.set(true);
        if (motion) this.animateHeight(fromHeight);
        this.scrollToTop();
      },
      { injector: this.injector },
    );
  }

  /** Animiert die Panelhöhe von `fromHeight` auf die neue, natürliche Höhe. */
  private animateHeight(fromHeight: number): void {
    const panel = this.host.nativeElement.querySelector<HTMLElement>('section.panel');
    if (!panel || typeof panel.animate !== 'function') return;
    const toHeight = panel.getBoundingClientRect().height;
    if (Math.abs(toHeight - fromHeight) < 2) return;
    panel.getAnimations?.().forEach((a) => a.cancel());
    panel.animate([{ height: `${fromHeight}px` }, { height: `${toHeight}px` }], {
      duration: RESIZE_MS,
      easing: 'ease-in-out',
    });
  }

  /** Neues Bild geladen: altes Bild darüber ausblenden. */
  onImageLoad(): void {
    if (this.prevImage()) this.prevFading.set(true);
  }

  onPrevFaded(): void {
    this.prevImage.set(null);
    this.prevFading.set(false);
  }

  openVideo(): void {
    const d = this.videoDialog()?.nativeElement;
    if (!d) return;
    this.videoOpen.set(true);
    if (typeof d.showModal === 'function') d.showModal();
    else d.setAttribute('open', '');
  }

  closeVideo(): void {
    const d = this.videoDialog()?.nativeElement;
    if (d && typeof d.close === 'function') d.close();
    else d?.removeAttribute('open');
    this.videoOpen.set(false);
  }

  /** Klick auf den dunklen Rand (das dialog-Element selbst) schließt das Overlay. */
  onOverlayClick(e: MouseEvent): void {
    if (e.target === e.currentTarget) this.closeVideo();
  }

  /**
   * Tasten im Overlay erreichen die globalen Kürzel nicht: Esc schließt nur das Video
   * (nicht das Panel), ←/→ wechseln nicht den Wein darunter.
   */
  onOverlayKeydown(e: KeyboardEvent): void {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      this.closeVideo();
    }
  }

  onClose(): void {
    this.close.emit();
  }
}
