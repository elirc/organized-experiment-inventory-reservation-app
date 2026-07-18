/**
 * Creates a cookie-backed session after validating login input.
 * The login form posts here, this route parses the request with Zod, calls
 * authService.login(), and writes the session cookie. A junior engineer often
 * forgets that session creation is a server concern, not a client concern.
 */

import { SESSION_COOKIE_NAME } from "@/lib/auth/constants";
import { AppError } from "@/lib/http/errors";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http/route-helpers";
import { loginSchema } from "@/lib/validation/authSchemas";
import { authService } from "@/services/authService";

export async function POST(request: Request) {
  try {
    const input = await parseJsonBody(request, loginSchema);
    const session = await authService.login(input);
    const response = jsonOk(session.user);

    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: session.token,
      expires: session.expiresAt,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });

    return response;
  } catch (error) {
    if (error instanceof AppError) {
      return jsonError(error);
    }

    return jsonError(new AppError("Unexpected server error", 500, "INTERNAL_ERROR"));
  }
}
