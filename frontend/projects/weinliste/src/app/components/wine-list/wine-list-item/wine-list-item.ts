import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { isPresent, Wine } from '@weinsprechstunde/shared';
import { RatingCircleComponent } from '../../rating-circle/rating-circle';
import { WineTileCoverComponent } from '../../wine-tile/wine-tile-cover/wine-tile-cover';

@Component({
  selector: 'app-wine-list-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RatingCircleComponent, WineTileCoverComponent],
  templateUrl: './wine-list-item.html',
  styleUrl: './wine-list-item.scss',
})
export class WineListItemComponent {
  readonly wine = input.required<Wine>();
  readonly active = input(false);
  readonly wineId = input<number | null>(null);
  readonly panelId = input<string | null>(null);
  readonly toggleDetail = output<Wine>();
  readonly isPresent = isPresent;
}
