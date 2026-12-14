/** An error the API reports to the caller with a status code and a message meant for the user. */
export class RelayError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'RelayError';
  }
}
