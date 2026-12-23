import { ERROR_CODES, type ErrorCode } from "@lucy/schemas";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  constructor(code: ErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
    this.status = ERROR_CODES[code];
  }
}
