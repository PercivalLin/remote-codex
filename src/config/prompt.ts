import type readline from "node:readline/promises";

interface AskOptions {
  defaultValue?: string;
  showDefault?: boolean;
  secret?: boolean;
  configuredLabel?: string;
  transform?: (value: string) => string;
}

export async function ask(rl: readline.Interface, label: string, options: AskOptions = {}): Promise<string> {
  const defaultValue = options.defaultValue ?? "";
  const shouldShowDefault = options.showDefault !== false;
  const shownDefault = shouldShowDefault ? (options.secret && defaultValue ? options.configuredLabel || "configured" : defaultValue) : "";
  const suffix = shownDefault ? ` [${shownDefault}]` : "";
  const answer = await rl.question(`${label}${suffix}: `);
  const value = answer.trim() || defaultValue;
  return options.transform ? options.transform(value) : value;
}
