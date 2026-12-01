import { Component, Input, ChangeDetectionStrategy } from '@angular/core';

/**
 * Displays the application title and aggregate link statistics.
 */
@Component({
  selector: 'app-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './app-header.component.html',
})
export class AppHeaderComponent {
  /** Total number of short URLs. */
  @Input() totalUrls = 0;

  /** Number of currently active short URLs. */
  @Input() activeCount = 0;

  /** Total clicks across the displayed URLs. */
  @Input() totalClicks = 0;
}
