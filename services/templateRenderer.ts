const VAR_RE = /\{\{\s*(\w+)\s*\}\}/g;

const allowed = new Set(["name", "email", "phone"]);

export function renderTemplate(
  template: string,
  vars: { name?: string | null; email?: string | null; phone?: string | null }
): string {
  return template.replace(VAR_RE, (match, key: string) => {
    if (!allowed.has(key)) return match;
    const v = vars[key as keyof typeof vars];
    return v == null || v === "" ? "" : String(v);
  });
}

export function extractTemplateVariables(content: string): string[] {
  const keys = new Set<string>();
  let m: RegExpExecArray | null;
  const re = new RegExp(VAR_RE);
  while ((m = re.exec(content)) !== null) {
    keys.add(m[1]);
  }
  return [...keys];
}
