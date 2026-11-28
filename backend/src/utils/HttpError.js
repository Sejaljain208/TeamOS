// A small custom error that carries a status code together with the message.
// Use: throw new HttpError(404, "Task not found");
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
