/** Only a response from the game service carries a rule code. Keep transport errors retryable. */
export class ServiceError extends Error {
  readonly code: string | undefined;

  constructor(body: unknown) {
    const data = body && typeof body === 'object' ? body : {};
    const message = 'message' in data && typeof data.message === 'string' && data.message;
    super(message || 'Unable to reach the game service.');
    this.code = 'code' in data && typeof data.code === 'string' ? data.code : undefined;
  }

  get admissionEnded() {
    return this.code === 'PARTY_GONE' || this.code === 'SIGN_IN';
  }
}
