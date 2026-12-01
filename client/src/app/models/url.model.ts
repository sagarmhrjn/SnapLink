/**
 * A URL resource returned by the client API.
 */
export interface UrlItem {
  id: string;
  shortCode: string;
  shortUrl: string;
  originalUrl: string;
  title: string | null;
  isActive: boolean;
  clickCount: number;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Fields accepted when creating a short URL.
 */
export interface CreateUrlPayload {
  originalUrl: string;
  customAlias?: string;
  title?: string;
  expiresAt?: string;
}

/**
 * Paginated URL-list response.
 */
export interface PaginatedUrls {
  items: UrlItem[];
  total: number;
  page: number;
  limit: number;
}

/**
 * Aggregate redirect analytics for a short URL.
 */
export interface UrlAnalytics {
  shortCode: string;
  totalClicks: number;
  uniqueVisitors: number;
  clicksByDay: Array<{ date: string; clicks: number }>;
  topReferrers: Array<{ referrer: string; clicks: number }>;
  recentClicks: Array<{
    clickedAt: string;
    referrer: string | null;
    userAgent: string;
  }>;
}
