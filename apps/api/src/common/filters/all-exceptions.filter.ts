import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from "@nestjs/common";
import type { Request, Response } from "express";
import { AppError } from "../app-error";

/** Every error leaves the API in the same envelope: { error: { code, message, requestId, details? } }. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger("Errors");

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { id?: string }>();
    const res = ctx.getResponse<Response>();
    const requestId = req.id ?? "unknown";

    let status = 500;
    let code = "INTERNAL";
    let message = "Something went wrong. The error has been logged.";
    let details: unknown;

    if (exception instanceof AppError) {
      ({ status, code, message, details } = exception);
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      code = status === 404 ? "NOT_FOUND" : status === 413 ? "PAYLOAD_TOO_LARGE" : status < 500 ? "VALIDATION_FAILED" : "INTERNAL";
      const body = exception.getResponse();
      message = typeof body === "string" ? body : ((body as { message?: string }).message ?? exception.message);
      if (Array.isArray(message)) message = message.join("; ");
    } else {
      // log the class and request id only; never request bodies or provider responses
      this.logger.error(`Unhandled ${exception instanceof Error ? exception.name : typeof exception} (requestId=${requestId})`, exception instanceof Error ? exception.stack : undefined);
    }
    res.status(status).json({ error: { code, message, requestId, ...(details !== undefined ? { details } : {}) } });
  }
}
