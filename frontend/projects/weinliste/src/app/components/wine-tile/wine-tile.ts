import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { isPresent, Wine } from '@weinsprechstunde/shared';
import { WineTileCoverComponent } from './wine-tile-cover/wine-tile-cover';
import { WineTileOverlayComponent } from './wine-tile-overlay/wine-tile-overlay';

@Component({
  selector: 'app-wine-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WineTileCoverComponent, WineTileOverlayComponent],
  templateUrl: './wine-tile.html',
  styleUrl: './wine-tile.scss',
})
export class WineTileComponent {
  readonly wine = input.required<Wine>();
  readonly showInfos = input<boolean>(false); // = fs.infoToggleActive von außen gebunden
  readonly active = input<boolean>(false);
  readonly wineId = input<number | null>(null);
  readonly panelId = input<string | null>(null);
  readonly toggleDetail = output<Wine>();
  readonly playDetail = output<Wine>();

  private readonly localOverlay = signal(false);
  readonly overlayVisible = computed(
    () => !this.active() && (this.showInfos() || this.localOverlay()),
  );
  readonly hasMedia = computed(
    () => isPresent(this.wine().audio) || isPresent(this.wine().video),
  );

  private overlayWasVisibleOnEnter = false;

  onMouseEnter(): void {
    if (!this.showInfos()) this.localOverlay.set(true);
  }
  onMouseLeave(): void {
    if (!this.showInfos()) this.localOverlay.set(false);
  }

  onTileClick(): void {
    // Erstkontakt (Tap auf Mobil) zeigt Overlay; ist es bereits sichtbar, öffnet der Klick das Detail.
    if (this.active() || this.overlayVisible()) {
      this.toggleDetail.emit(this.wine());
    } else if (!this.showInfos()) {
      this.localOverlay.set(true);
    }
  }

  onTileKey(e: Event): void {
    if (e.target !== e.currentTarget) return; // Taste kam von einem Kind (Play-Button)
    e.preventDefault(); // Leertaste scrollt nicht
    if ((e as KeyboardEvent).repeat) return;
    this.toggleDetail.emit(this.wine());
  }

  onPlay(e: Event): void {
    e.stopPropagation();
    this.playDetail.emit(this.wine());
  }
}
