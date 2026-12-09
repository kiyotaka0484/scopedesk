import { validateProductionEnv } from "@/lib/env";

export async function register() {
  validateProductionEnv();
}
