/** Where to go after signing in: a path of this site only. "//host" and "/\host" are read by browsers as another
 * site, so `?next=` could otherwise send the user anywhere (open redirect). Tabs and line breaks are refused to
 * prevent newline-injection bypasses. */
export function pathOnThisSite(next: string | null): string {
  if (!next || /[\r\n\t]/.test(next) || !/^\/(?![/\\])/.test(next)) {
    return "/";
  }
  return next;
}
