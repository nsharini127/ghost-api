// Storage-level errors shared by all repo implementations.
// Routes translate DuplicateSlugError to HttpError(409, 'CONFLICT').
export class DuplicateSlugError extends Error {
  constructor(slug) {
    super(`Endpoint slug already exists: ${slug}`);
    this.name = 'DuplicateSlugError';
    this.code = 'DUPLICATE_SLUG';
    this.slug = slug;
  }
}
