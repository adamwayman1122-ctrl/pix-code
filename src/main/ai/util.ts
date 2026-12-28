/** Removes a wrapping ``` fence the model may add around code, keeping the code itself untouched. */
export function stripFences(t: string): string {
  const m = /^\s*```[\w+-]*\r?\n([\s\S]*?)\r?\n?```\s*$/.exec(t)
  return m ? m[1] : t.replace(/^\r?\n+/, '').replace(/\s+$/, '')
}
