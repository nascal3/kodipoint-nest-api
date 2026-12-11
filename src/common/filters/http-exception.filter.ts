import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';

type ErrorResponse = {
  message?: string | string[];
  error?: string;
  statusCode?: number;
  details?: string;
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();

    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const frontendUrl = process.env.FRONTEND_URL;
    if (
      frontendUrl &&
      status === HttpStatus.SERVICE_UNAVAILABLE &&
      request.method === 'GET' &&
      /\/auth\/google(?:\/redirect)?\/?$/.test(request.path)
    ) {
      const errorUrl = new URL('/auth/error', frontendUrl);
      errorUrl.searchParams.set(
        'message',
        'Google sign-in is temporarily unavailable. Please try again shortly.',
      );
      response.redirect(errorUrl.toString());
      return;
    }

    const exceptionResponse: unknown = isHttpException
      ? exception.getResponse()
      : null;

    const normalized = this.normalizeErrorResponse(exceptionResponse);

    response.status(status).json({
      success: false,
      statusCode: status,
      timestamp: new Date().toISOString(),
      // path: request.url,
      // method: request.method,
      message: normalized.message,
      ...(normalized.error ? { error: normalized.error } : {}),
      ...(normalized.details
        ? { details: normalized.details }
        : process.env.NODE_ENV === 'development' && exception instanceof Error
          ? { details: exception.message }
          : {}),
    });
  }

  private normalizeErrorResponse(value: unknown): {
    message: string | string[];
    error?: string;
    details?: string;
  } {
    if (typeof value === 'string') {
      return {
        message: value,
      };
    }

    if (this.isErrorResponse(value)) {
      return {
        message: value.message ?? 'Request failed',
        ...(value.error ? { error: value.error } : {}),
        ...(value.details ? { details: value.details } : {}),
      };
    }

    return {
      message: 'Internal server error',
    };
  }

  private isErrorResponse(value: unknown): value is ErrorResponse {
    return typeof value === 'object' && value !== null;
  }
}
