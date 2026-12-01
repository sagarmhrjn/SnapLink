import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CreateUrlPayload,
  PaginatedUrls,
  UrlAnalytics,
  UrlItem,
} from '../models/url.model';

@Injectable({ providedIn: 'root' })
/**
 * Client API for the URL-shortening REST endpoints.
 *
 * All methods return cold RxJS observables and perform HTTP requests only
 * when the caller subscribes.
 */
export class UrlApiService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = 'http://localhost:3001/api/v1/urls';

  /**
   * Creates a short URL.
   * @param payload URL creation options.
   * @returns An observable containing the created URL.
   */
  createUrl(payload: CreateUrlPayload): Observable<UrlItem> {
    return this.http.post<UrlItem>(this.apiBase, payload);
  }

  /**
   * Lists URLs using server-side pagination and optional search.
   * @param page One-based page number.
   * @param limit Maximum number of items to return.
   * @param search Optional code, destination, or title search term.
   * @returns An observable containing the paginated URL list.
   */
  listUrls(page = 1, limit = 20, search = ''): Observable<PaginatedUrls> {
    let params = new HttpParams()
      .set('page', page)
      .set('limit', limit);
    if (search.trim()) {
      params = params.set('search', search.trim());
    }
    return this.http.get<PaginatedUrls>(this.apiBase, { params });
  }

  /**
   * Enables or disables a short URL.
   * @param shortCode Short code to update.
   * @param isActive Whether the short URL should accept redirects.
   * @returns An observable containing the updated URL.
   */
  toggleStatus(shortCode: string, isActive: boolean): Observable<UrlItem> {
    return this.http.patch<UrlItem>(`${this.apiBase}/${shortCode}/status`, {
      isActive,
    });
  }

  /**
   * Deletes a short URL and its associated click events.
   * @param shortCode Short code to delete.
   * @returns An observable reporting whether the deletion succeeded.
   */
  deleteUrl(shortCode: string): Observable<{ deleted: boolean; shortCode: string }> {
    return this.http.delete<{ deleted: boolean; shortCode: string }>(
      `${this.apiBase}/${shortCode}`,
    );
  }

  /**
   * Retrieves redirect analytics for a short URL.
   * @param shortCode Short code whose analytics should be loaded.
   * @returns An observable containing aggregate and recent click data.
   */
  getAnalytics(shortCode: string): Observable<UrlAnalytics> {
    return this.http.get<UrlAnalytics>(`${this.apiBase}/${shortCode}/analytics`);
  }
}
