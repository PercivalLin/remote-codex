import { asObject } from "../utils";

export function getNestedValue(config: Record<string, any>, keyPath: string[]): any {
  let current: any = config;
  for (const segment of keyPath) {
    if (!current || typeof current !== "object") return undefined;
    current = current[segment];
  }
  return current;
}

export function setNestedValue(config: Record<string, any>, keyPath: string[], value: any): void {
  let current: any = config;
  for (const segment of keyPath.slice(0, -1)) {
    current[segment] = asObject(current[segment]);
    current = current[segment];
  }
  current[keyPath[keyPath.length - 1]] = value;
}
