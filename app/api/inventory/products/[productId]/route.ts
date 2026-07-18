/**
 * Updates a single product while preserving the centralized stock rules.
 * Product actions from the dashboard call this route, which checks inventory
 * permissions, parses the payload, and calls inventoryService.updateProduct().
 * A junior engineer often forgets patch endpoints still need full validation.
 */

import { buildRequestContext } from "@/lib/http/request-context";
import { parseJsonBody, withRouteHandler } from "@/lib/http/route-helpers";
import { updateProductSchema } from "@/lib/validation/productSchemas";
import { inventoryService } from "@/services/inventoryService";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ productId: string }> },
) {
  return withRouteHandler(async () => {
    const context = await buildRequestContext("manageInventory");
    const input = await parseJsonBody(request, updateProductSchema);
    const { productId } = await params;
    return inventoryService.updateProduct(productId, input, context.actor);
  });
}
