import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  CreateUrlPayload,
  UrlAnalytics,
  UrlItem,
} from './models/url.model';
import { UrlApiService } from './services/url-api.service';
import { AppHeaderComponent } from './components/app-header/app-header.component';
import { ShortenUrlFormComponent } from './components/shorten-url-form/shorten-url-form.component';
import { LinkListComponent } from './components/link-list/link-list.component';
import { AnalyticsPanelComponent } from './components/analytics-panel/analytics-panel.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    AppHeaderComponent,
    ShortenUrlFormComponent,
    LinkListComponent,
    AnalyticsPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './app.component.html',
})
export class AppComponent implements OnInit {
  private readonly api = inject(UrlApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly urls = signal<UrlItem[]>([]);
  readonly totalUrls = signal<number>(0);
  readonly loadingList = signal<boolean>(false);
  readonly submitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly createdLink = signal<UrlItem | null>(null);
  readonly copiedCode = signal<string | null>(null);
  readonly searchQuery = signal<string>('');

  readonly selectedAnalytics = signal<UrlAnalytics | null>(null);
  readonly loadingAnalytics = signal<boolean>(false);

  readonly totalClicks = computed(() =>
    this.urls().reduce((sum, item) => sum + item.clickCount, 0),
  );
  readonly activeCount = computed(
    () => this.urls().filter((item) => item.isActive).length,
  );

  ngOnInit(): void {
    this.loadUrls();
  }

  /** Loads the first page of links, optionally filtered by the search query. */
  loadUrls(): void {
    this.loadingList.set(true);
    this.api
      .listUrls(1, 50, this.searchQuery())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.urls.set(res.items);
          this.totalUrls.set(res.total);
          this.loadingList.set(false);
        },
        error: () => {
          this.errorMessage.set('Could not load links from NestJS backend.');
          this.loadingList.set(false);
        },
      });
  }

  /** Updates the search query and reloads the URL list. */
  onSearchChange(value: string): void {
    this.searchQuery.set(value);
    this.loadUrls();
  }

  /** Submits a validated shorten-URL payload. */
  submit(payload: CreateUrlPayload): void {
    this.submitting.set(true);
    this.errorMessage.set(null);
    this.createdLink.set(null);

    this.api
      .createUrl(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.createdLink.set(created);
          this.submitting.set(false);
          this.loadUrls();
        },
        error: (err) => {
          this.errorMessage.set(this.getApiErrorMessage(err));
          this.submitting.set(false);
        },
      });
  }

  /** Copies a short URL to the clipboard and briefly displays copied feedback. */
  copyShortUrl(item: UrlItem): void {
    navigator.clipboard.writeText(item.shortUrl);
    this.copiedCode.set(item.shortCode);
    setTimeout(() => {
      if (this.copiedCode() === item.shortCode) {
        this.copiedCode.set(null);
      }
    }, 2000);
  }

  /** Toggles whether a short URL accepts redirects. */
  toggleStatus(item: UrlItem): void {
    this.api
      .toggleStatus(item.shortCode, !item.isActive)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.urls.update((list) =>
            list.map((u) =>
              u.shortCode === updated.shortCode ? updated : u,
            ),
          );
        },
      });
  }

  /** Deletes a short URL and removes it from the current view. */
  deleteLink(item: UrlItem): void {
    this.api
      .deleteUrl(item.shortCode)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.urls.update((list) =>
            list.filter((u) => u.shortCode !== item.shortCode),
          );
          this.totalUrls.update((n) => Math.max(0, n - 1));
          if (this.selectedAnalytics()?.shortCode === item.shortCode) {
            this.selectedAnalytics.set(null);
          }
        },
      });
  }

  /** Opens analytics for a short URL. */
  openAnalytics(item: UrlItem): void {
    this.loadingAnalytics.set(true);
    this.api
      .getAnalytics(item.shortCode)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (analytics) => {
          this.selectedAnalytics.set(analytics);
          this.loadingAnalytics.set(false);
        },
        error: () => {
          this.loadingAnalytics.set(false);
        },
      });
  }

  /** Closes the analytics panel. */
  closeAnalytics(): void {
    this.selectedAnalytics.set(null);
  }

  /** Converts an HTTP error response into a message suitable for the UI. */
  private getApiErrorMessage(error: unknown): string {
    if (
      typeof error === 'object' &&
      error !== null &&
      'error' in error &&
      typeof error.error === 'object' &&
      error.error !== null &&
      'message' in error.error
    ) {
      const message = error.error.message;
      if (Array.isArray(message)) {
        return message.join(', ');
      }
      if (typeof message === 'string') {
        return message;
      }
    }
    return 'Failed to shorten URL.';
  }
}
