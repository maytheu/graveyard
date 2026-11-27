import path from "path";

const WORK_ROOT = process.env.WORK_DIR ?? path.join(process.cwd(), "work");

export function workPath(...parts: string[]): string {
  return path.join(WORK_ROOT, ...parts);
}
