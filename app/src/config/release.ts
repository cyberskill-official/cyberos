// The release version of a build (T-NOTE01-01; spec REQ-NOTE-01). next.config.ts gives it to the build as CYBEROS_RELEASE, so it is
// a fact of the build, not a setting of the installation. The installer sets the same name in the functions, for the update check
// (runningRelease in installation.ts). In an installed release the two values are equal. The release workflow builds on a tag, and
// GitHub gives the name of the tag to each step. A build on another ref, or on a computer of a person, has no release version.
export function releaseOfBuild(env: Record<string, string | undefined>): string | null {
  if (env.GITHUB_REF_TYPE !== "tag") return null;
  return /^sdd-v((?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}(?:-candidate\.[1-9]\d{0,5})?)$/.exec(env.GITHUB_REF_NAME ?? "")?.[1] ?? null;
}
