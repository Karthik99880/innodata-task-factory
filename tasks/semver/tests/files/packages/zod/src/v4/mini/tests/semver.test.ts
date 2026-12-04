import { expect, expectTypeOf, test } from "vitest";

import * as z from "zod/mini";

test("z.semver parses valid versions", () => {
  const schema = z.semver();
  for (const version of ["0.0.0", "1.2.3", "99999999999999999999.0.0", "1.0.0-0a", "1.0.0-rc.1+build.123", "1.0.0+001"]) {
    expect(z.parse(schema, version)).toBe(version);
  }
});

test("z.semver rejects invalid versions", () => {
  const schema = z.semver();
  for (const input of ["v1.2.3", "1.2.3-01", "1.2.3-", "1.2.3+", "1.2.3.4", "01.2.3", "1.2", ""]) {
    expect(z.safeParse(schema, input).success).toBe(false);
  }
  expect(() => z.parse(schema, "v1.2.3")).toThrow();
});

test("z.semver reports one invalid_format issue with format 'semver'", () => {
  const result = z.safeParse(z.semver(), "1.2.3.4");
  expect(result.success).toBe(false);
  expect(result.error!.issues).toHaveLength(1);
  expect(result.error!.issues[0]).toMatchObject({ code: "invalid_format", format: "semver", path: [] });
});

test("z.semver rejects non-string input with invalid_type", () => {
  for (const input of [123, null, undefined, {}]) {
    const result = z.safeParse(z.semver(), input);
    expect(result.success).toBe(false);
    expect(result.error!.issues[0]).toMatchObject({ code: "invalid_type", expected: "string" });
  }
});

test("z.semver works as a check on z.string()", () => {
  const schema = z.string().check(z.semver());
  expect(z.parse(schema, "2.0.0-beta.1")).toBe("2.0.0-beta.1");
  const result = z.safeParse(schema, "1.2.3-alpha..1");
  expect(result.success).toBe(false);
  expect(result.error!.issues).toHaveLength(1);
  expect(result.error!.issues[0]).toMatchObject({ code: "invalid_format", format: "semver" });
});

test("z.semver accepts a custom error message", () => {
  expect(z.safeParse(z.semver("Bad version"), "1.2").error!.issues[0].message).toBe("Bad version");
  expect(z.safeParse(z.semver({ error: "Bad version" }), "1.2").error!.issues[0].message).toBe("Bad version");
});

test("z.semver reports the path inside an object", () => {
  const result = z.safeParse(z.object({ version: z.semver() }), { version: "v1.0.0" });
  expect(result.success).toBe(false);
  expect(result.error!.issues[0]).toMatchObject({ code: "invalid_format", format: "semver", path: ["version"] });
});

test("z.semver pattern, JSON Schema and types", () => {
  const schema = z.semver();
  expect(schema._zod.def.format).toBe("semver");
  expect(schema._zod.def.pattern).toBe(z.regexes.semver);
  expect(z.toJSONSchema(schema)).toEqual({
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "string",
    format: "semver",
    pattern: z.regexes.semver.source,
  });
  expectTypeOf(schema).toEqualTypeOf<z.ZodMiniCustomStringFormat<"semver">>();
  expectTypeOf<z.infer<typeof schema>>().toEqualTypeOf<string>();
  expectTypeOf<z.input<typeof schema>>().toEqualTypeOf<string>();
});
