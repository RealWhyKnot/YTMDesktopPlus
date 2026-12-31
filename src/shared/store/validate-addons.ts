import type { StoreSchema } from "./schema";
import { isRecord } from "../unknown";
import { isBoolean, isString, objectOf, optional, recordOf, type Guard } from "../validation";

export const isAddonsStoreSection: Guard<StoreSchema["addons"]> = objectOf({
  states: recordOf(objectOf({ enabled: isBoolean, riskAcknowledged: optional(isBoolean), fingerprint: optional(isString) })),
  settings: recordOf(isRecord),
});
