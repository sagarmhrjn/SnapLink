import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UrlItem } from '../../models/url.model';

/**
 * Displays the URL table and emits row and search actions.
 */
@Component({
  selector: 'app-link-list',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './link-list.component.html',
})
export class LinkListComponent {
  /** URLs currently displayed in the table. */
  @Input() urls: UrlItem[] = [];

  /** Whether the URL list is loading. */
  @Input() loading = false;

  /** Current search term. */
  @Input() searchQuery = '';

  /** Short code for which copy feedback is displayed. */
  @Input() copiedCode: string | null = null;

  /** Emits an updated search term. */
  @Output() searchChange = new EventEmitter<string>();

  /** Emits a request to refresh the list. */
  @Output() refresh = new EventEmitter<void>();

  /** Emits a URL to copy. */
  @Output() copy = new EventEmitter<UrlItem>();

  /** Emits a URL for which analytics should be loaded. */
  @Output() analytics = new EventEmitter<UrlItem>();

  /** Emits a URL whose active state should change. */
  @Output() toggle = new EventEmitter<UrlItem>();

  /** Emits a URL to delete. */
  @Output() delete = new EventEmitter<UrlItem>();
}
