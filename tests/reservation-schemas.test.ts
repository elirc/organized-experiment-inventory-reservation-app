import { describe, expect, it } from "vitest";

import { createReservationSchema } from "@/lib/validation/reservationSchemas";

describe("createReservationSchema", () => {
  it("rejects duplicate product lines before business logic runs", () => {
    // This catches bad request shapes early so the service layer never needs to
    // untangle duplicate line semantics after stock counters are involved.
    const result = createReservationSchema.safeParse({
      customerName: "Taylor Reed",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      lines: [
        { productId: "ck12345678901234567890123", quantity: 1 },
        { productId: "ck12345678901234567890123", quantity: 2 },
      ],
    });

    expect(result.success).toBe(false);
  });
});
