export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class ConcurrencyError extends AppError {
  constructor(message = 'Exchange was updated concurrently. Please reload and try again.') {
    super(409, 'CONFLICT', message);
    this.name = 'ConcurrencyError';
  }
}

export class StorageError extends AppError {
  constructor(message = 'Persistent storage operation failed.') {
    super(503, 'STORAGE_ERROR', message);
    this.name = 'StorageError';
  }
}
