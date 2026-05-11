import { ZodError } from "zod";

export class AppError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = "INTERNAL_ERROR") {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export function toErrorPayload(
  error: unknown,
  fallbackMessage: string,
  fallbackCode = "INTERNAL_ERROR",
) {
  if (error instanceof AppError) {
    return {
      status: error.status,
      error: {
        message: error.message,
        code: error.code,
      },
    };
  }

  if (error instanceof ZodError) {
    return {
      status: 400,
      error: {
        message: error.issues[0]?.message ?? fallbackMessage,
        code: "INVALID_REQUEST",
      },
    };
  }

  if (error instanceof Error) {
    return {
      status: 500,
      error: {
        message: error.message || fallbackMessage,
        code: fallbackCode,
      },
    };
  }

  return {
    status: 500,
    error: {
      message: fallbackMessage,
      code: fallbackCode,
    },
  };
}
