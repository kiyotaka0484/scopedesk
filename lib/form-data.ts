/** Safely extracts a string field from `FormData`, returning `""` for missing or File values. */
export function readFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}
