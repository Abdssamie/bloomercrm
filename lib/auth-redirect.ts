export function sanitizeReturnTo(value: string | null | undefined): string {
  if (!value) {
    return "/dashboard";
  }
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/dashboard";
  }
  return value;
}
