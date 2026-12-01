import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import { UrlAnalytics } from '../../models/url.model';

/**
 * Displays loading and analytics states for a selected short URL.
 */
@Component({
  selector: 'app-analytics-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './analytics-panel.component.html',
})
export class AnalyticsPanelComponent {
  /** Whether analytics are loading. */
  @Input() loading = false;

  /** Analytics to display, or null while closed. */
  @Input() analytics: UrlAnalytics | null = null;

  /** Emits a request to close the panel. */
  @Output() closed = new EventEmitter<void>();
}
