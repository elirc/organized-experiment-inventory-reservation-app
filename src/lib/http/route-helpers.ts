/**
 * Wraps route handlers with consistent error translation and input parsing.
 * API route files in app/api/* call these helpers, and downstream services throw
 * AppError subclasses that become predictable JSON responses here. A junior
 * engineer often repeats try/catch blocks per route and drifts response shapes.
 */

import { ZodError, type ZodSchema } from "zod";
import { NextResponse } from "next/server";

import { AppError, ValidationBoundaryError } from "@/lib/http/errors";

export function jsonOk<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export function jsonError(error: AppError) {
  return NextResponse.json(
    {
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
    },
    { status: error.status },
  );
}

export async function parseJsonBody<T>(request: Request, schema: ZodSchema<T>) {
  try {
    const body = await request.json();
    return schema.parse(body);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new ValidationBoundaryError("Request body failed validation", error.flatten());
    }

    if (error instanceof SyntaxError) {
      throw new ValidationBoundaryError("Request body must be valid JSON");
    }

    throw error;
  }
}

export async function withRouteHandler<T>(handler: () => Promise<T>) {
  try {
    return jsonOk(await handler());
  } catch (error) {
    if (error instanceof AppError) {
      return jsonError(error);
    }

    if (error instanceof ZodError) {
      return jsonError(new ValidationBoundaryError("Request failed validation", error.flatten()));
    }

    return jsonError(new AppError("Unexpected server error", 500, "INTERNAL_ERROR"));
  }
}
