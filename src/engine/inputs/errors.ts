export type ErrorCode = 'too-large' | 'unsupported' | 'empty' | 'corrupt' | 'cancelled' | 'worker';
export class InputError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'InputError';
  }
}
