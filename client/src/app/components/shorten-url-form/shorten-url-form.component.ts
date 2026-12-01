import { Component, EventEmitter, inject, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CreateUrlPayload, UrlItem } from '../../models/url.model';

/**
 * Handles URL-entry validation and short-URL creation feedback.
 */
@Component({
  selector: 'app-shorten-url-form',
  standalone: true,
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './shorten-url-form.component.html',
})
export class ShortenUrlFormComponent {
  private readonly fb = inject(FormBuilder);

  /** Whether a create request is currently in progress. */
  @Input() submitting = false;

  /** Error message returned by or caused by the API. */
  @Input() errorMessage: string | null = null;

  /** The most recently created short URL. */
  private _createdLink: UrlItem | null = null;

  @Input()
  set createdLink(value: UrlItem | null) {
    this._createdLink = value;
    if (value) {
      this.form.reset({
        originalUrl: '',
        customAlias: '',
        title: '',
        expiresAt: '',
      });
    }
  }
  get createdLink(): UrlItem | null {
    return this._createdLink;
  }

  /** Short code for which copy feedback is displayed. */
  @Input() copiedCode: string | null = null;

  /** Emits a validated URL creation payload. */
  @Output() submitted = new EventEmitter<CreateUrlPayload>();

  /** Emits the URL that should be copied. */
  @Output() copied = new EventEmitter<UrlItem>();

  /** Reactive form containing URL creation fields. */
  readonly form = this.fb.nonNullable.group({
    originalUrl: [
      '',
      [Validators.required, Validators.pattern(/^https?:\/\/.+/i)],
    ],
    customAlias: ['', [Validators.pattern(/^[a-zA-Z0-9_-]{3,32}$/)]],
    title: [''],
    expiresAt: [''],
  });

  /** Validates the form and emits its API payload. */
  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    this.submitted.emit({
      originalUrl: raw.originalUrl.trim(),
      customAlias: raw.customAlias.trim() || undefined,
      title: raw.title.trim() || undefined,
      expiresAt: raw.expiresAt
        ? new Date(raw.expiresAt).toISOString()
        : undefined,
    });
  }

  /** Emits a request to copy a created URL. */
  copy(created: UrlItem): void {
    this.copied.emit(created);
  }
}
