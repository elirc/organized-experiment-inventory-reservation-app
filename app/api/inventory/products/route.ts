/**
 * Lists products and creates new product records through the service layer.
 * Client hooks call this route, which builds a request context, validates input,
 * and delegates to inventoryService. A junior engineer often mutates Prisma
 * directly here and bypasses alert sync or audit logging.
 */

import { buildRequestContext } from "@/lib/http/request-context";
import { parseJsonBody, withRouteHandler } from "@/lib/http/route-helpers";
import { createProductSchema } from "@/lib/validation/productSchemas";
import { inventoryService } from "@/services/inventoryService";

export async function GET() {
  return withRouteHandler(async () => {
    await buildRequestContext("viewInventory");
    return inventoryService.listProducts();
  });
}

export async function POST(request: Request) {
  return withRouteHandler(async () => {
    const context = await buildRequestContext("manageInventory");
    const input = await parseJsonBody(request, createProductSchema);
    return inventoryService.createProduct(input, context.actor);
  });
}
