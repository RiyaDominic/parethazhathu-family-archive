import { handle } from "../_shared/runtime.ts";
import { retryDeliveries } from "../_shared/jobs.ts";
handle(retryDeliveries);
