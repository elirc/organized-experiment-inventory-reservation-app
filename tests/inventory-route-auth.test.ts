import { beforeEach, describe, expect, it, vi } from "vitest";

const requireSessionUserMock = vi.fn();
const updateProductMock = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireSessionUser: requireSessionUserMock,
}));

vi.mock("@/services/inventoryService", () => ({
  inventoryService: {
    updateProduct: updateProductMock,
  },
}));

const { PATCH } = await import("../app/api/inventory/products/[productId]/route");

describe("inventory product PATCH authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects clerks from updating inventory with a 403 response", async () => {
    // This matters because stock edits are financially sensitive; a missing role
    // check here would let front-line users silently rewrite inventory truth.
    requireSessionUserMock.mockResolvedValue({
      id: "user-clerk",
      email: "clerk@corner-store.test",
      name: "Chris Clerk",
      role: "CLERK",
    });

    const request = new Request("http://localhost/api/inventory/products/product-1", {
      method: "PATCH",
      body: JSON.stringify({ onHandQuantity: 10 }),
    });

    const response = await PATCH(request, {
      params: Promise.resolve({ productId: "product-1" }),
    });

    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload.error.code).toBe("FORBIDDEN");
    expect(updateProductMock).not.toHaveBeenCalled();
  });
});
