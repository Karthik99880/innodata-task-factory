import { expect, expectTypeOf, test } from "vitest";
import * as z from "zod/mini";

test("z.semver (mini) parses valid versions", () => {
  const schema = z.semver();
  for (const version of ["0.0.0", "1.2.3", "1.0.0-alpha.1", "1.0.0+build.7", "2.0.0-rc.1+sha.5114f85"]) {
    expect(z.parse(schema, version)).toBe(version);
  }
});

test("z.semver (mini) rejects invalid versions", () => {
  const schema = z.semver();
  for (const input of ["01.2.3", "1.2", "v1.2.3", "1.2.3-", "1.2.3+", "1.2.3-01", ""]) {
    expect(z.safeParse(schema, input).success).toBe(false);
  }
});

test("z.semver (mini) issue shape and custom message", () => {
  // zod/mini ships without a default locale, so only the issue shape is checked here
  expect(z.safeParse(z.semver(), "1.2").error!.issues[0]).toMatchObject({
    code: "invalid_format",
    format: "semver",
  });
  expect(z.safeParse(z.semver("Bad version"), "1.2").error!.issues[0].message).toBe("Bad version");
});

test("z.semver (mini) types", () => {
  const schema = z.semver();
  expectTypeOf(schema).toEqualTypeOf<z.ZodMiniCustomStringFormat<"semver">>();
  expectTypeOf<z.output<typeof schema>>().toEqualTypeOf<string>();
  expect(z.parse(z.string().check(z.semver()), "1.2.3")).toBe("1.2.3");
});
