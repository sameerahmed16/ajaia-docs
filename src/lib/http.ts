import { NextResponse } from "next/server";
import { AppError, badRequest } from "./errors";

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/**
 * Wraps a route handler so every failure becomes a consistent JSON error:
 *   { error: { code, message, details? } }
 * Unknown errors are logged server-side and returned as a generic 500.
 */
export function route<C>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof AppError) {
        return NextResponse.json(
          { error: { code: err.code, message: err.message, details: err.details } },
          { status: err.status },
        );
      }
      console.error("[api] unhandled error", err);
      return NextResponse.json(
        { error: { code: "internal", message: "Something went wrong on our side. Please try again." } },
        { status: 500 },
      );
    }
  };
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw badRequest("Request body must be valid JSON.");
  }
}

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
