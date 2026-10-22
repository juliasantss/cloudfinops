// Mesmo conceito do HttpError.js usado pelo professor.
export class HttpError extends Error {
  constructor(message: string, public code = 400) {
    super(message);
  }
}
