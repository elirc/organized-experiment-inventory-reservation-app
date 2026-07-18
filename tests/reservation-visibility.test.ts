import { describe, expect, it, vi } from "vitest";

const findVisibleByIdMock = vi.fn();

vi.mock("@/repositories/reservationRepository", () => ({
  reservationRepository: {
    findVisibleById: findVisibleByIdMock,
    listVisible: vi.fn(),
    create: vi.fn(),
    updateLifecycle: vi.fn(),
  },
}));

const { NotFoundError } = await import("@/lib/http/errors");
const { reservationService } = await import("@/services/reservationService");

describe("reservationService.getReservation visibility", () => {
  it("returns not found when a clerk asks for another clerk's reservation", async () => {
    // This guards against ID enumeration leaks; if this behavior regresses,
    // clerks could learn about or inspect reservations they do not own.
    findVisibleByIdMock.mockResolvedValue(null);

    await expect(
      reservationService.getReservation("reservation-owned-by-someone-else", {
        id: "clerk-2",
        email: "clerk-2@corner-store.test",
        name: "Second Clerk",
        role: "CLERK",
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
