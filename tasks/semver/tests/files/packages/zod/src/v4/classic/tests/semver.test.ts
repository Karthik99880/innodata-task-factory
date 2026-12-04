import { expect, expectTypeOf, test } from "vitest";

import * as z from "zod/v4";

const VALID = [
  "0.0.0",
  "1.2.3",
  "10.20.30",
  "99999999999999999999.0.0",
  "1.0.0-alpha",
  "1.0.0-alpha.1",
  "1.0.0-0.3.7",
  "1.0.0-x.7.z.92",
  "1.0.0-0A.is.legal",
  "1.0.0-x-y-z.--",
  "1.0.0-alpha+001",
  "1.0.0+20130313144700",
  "1.0.0-beta+exp.sha.5114f85",
  "1.0.0+21AF26D3----117B344092BD",
  "1.0.0-rc.1+build.123",
  "1.0.0-alpha-a.b-c-somethinglong+build.1-aef.1-its-okay",
];

const INVALID = [
  "",
  "1",
  "1.2",
  "1.2.3.4",
  "01.2.3",
  "1.02.3",
  "1.2.03",
  "v1.2.3",
  "V1.2.3",
  "1.2.3-",
  "1.2.3+",
  "1.2.3-+",
  "1.2.3-01",
  "1.2.3-alpha.01",
  "1.2.3-alpha..1",
  "1.2.3+build..1",
  "1.2.3+build+meta",
  "1.2.3-alpha_beta",
  "-1.2.3",
  " 1.2.3",
  "1.2.3 ",
  "1.2.3\n",
  "a.b.c",
];

test("z.semver accepts valid SemVer 2.0.0 strings", () => {
  const schema = z.semver();
  for (const version of VALID) expect(schema.parse(version)).toBe(version);
});

test("z.semver rejects invalid SemVer strings", () => {
  const schema = z.semver();
  const accepted = INVALID.filter((input) => schema.safeParse(input).success);
  expect(accepted).toEqual([]);
});

test("z.semver accepts arbitrarily large version numbers", () => {
  expect(z.semver().safeParse("99999999999999999999.99999999999999999999.99999999999999999999").success).toBe(true);
});

test("z.semver rejects a leading v", () => {
  expect(z.semver().safeParse("v1.2.3").success).toBe(false);
  expect(z.semver().safeParse("V1.2.3").success).toBe(false);
});

test("z.semver rejects leading zeros in numeric identifiers", () => {
  const schema = z.semver();
  expect(schema.safeParse("0.0.0").success).toBe(true);
  expect(schema.safeParse("1.0.0-0").success).toBe(true);
  expect(schema.safeParse("00.1.1").success).toBe(false);
  expect(schema.safeParse("1.00.1").success).toBe(false);
  expect(schema.safeParse("1.1.00").success).toBe(false);
  expect(schema.safeParse("1.0.0-00").success).toBe(false);
  expect(schema.safeParse("1.2.3-01").success).toBe(false);
});

test("z.semver allows digit-led alphanumeric pre-release ids and leading zeros in build metadata", () => {
  expect(z.semver().safeParse("1.0.0-0a").success).toBe(true);
  expect(z.semver().safeParse("1.0.0+001").success).toBe(true);
  expect(z.semver().safeParse("1.0.0-alpha+001.0002").success).toBe(true);
});

test("z.semver rejects empty pre-release or build parts", () => {
  const schema = z.semver();
  for (const input of ["1.2.3-", "1.2.3+", "1.2.3-+", "1.2.3-alpha+", "1.2.3-.alpha", "1.2.3+build.", "1.2.3-alpha..1"]) {
    expect(schema.safeParse(input).success).toBe(false);
  }
});

test("z.semver rejects a fourth component", () => {
  expect(z.semver().safeParse("1.2.3.4").success).toBe(false);
  expect(z.semver().safeParse("1.2.3.4-alpha").success).toBe(false);
});

test("z.semver rejects non-string input with invalid_type", () => {
  const schema = z.semver();
  for (const input of [123, null, undefined, {}, ["1.2.3"]]) {
    const result = schema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error!.issues).toHaveLength(1);
    expect(result.error!.issues[0]).toMatchObject({ code: "invalid_type", expected: "string" });
  }
});

test("z.semver reports one invalid_format issue with format 'semver' and the default message", () => {
  const result = z.semver().safeParse("v1.2.3");
  expect(result.success).toBe(false);
  expect(result.error!.issues).toHaveLength(1);
  expect(result.error!.issues[0]).toMatchObject({
    code: "invalid_format",
    format: "semver",
    path: [],
    message: "Invalid semver",
  });
});

test("z.semver accepts a custom error message", () => {
  expect(z.semver("Bad version").safeParse("1.2").error!.issues[0].message).toBe("Bad version");
  expect(z.semver({ error: "Bad version" }).safeParse("1.2").error!.issues[0].message).toBe("Bad version");
  expect(z.semver({ message: "Bad version" }).safeParse("1.2").error!.issues[0].message).toBe("Bad version");
});

test("z.semver reports the path inside an object", () => {
  const schema = z.object({ name: z.string(), version: z.semver() });
  expect(schema.parse({ name: "pkg", version: "1.0.0" })).toEqual({ name: "pkg", version: "1.0.0" });
  const result = schema.safeParse({ name: "pkg", version: "1.0" });
  expect(result.success).toBe(false);
  expect(result.error!.issues).toHaveLength(1);
  expect(result.error!.issues[0]).toMatchObject({ code: "invalid_format", format: "semver", path: ["version"] });
});

test("z.semver works as a check on z.string()", () => {
  const schema = z.string().check(z.semver());
  expect(schema.parse("1.2.3-beta.1")).toBe("1.2.3-beta.1");
  const result = schema.safeParse("1.2.3-01");
  expect(result.success).toBe(false);
  expect(result.error!.issues).toHaveLength(1);
  expect(result.error!.issues[0]).toMatchObject({ code: "invalid_format", format: "semver", message: "Invalid semver" });
});

test("z.regexes.semver is exported and used by the schema", () => {
  expect(z.regexes.semver).toBeInstanceOf(RegExp);
  expect(z.core.regexes.semver).toBe(z.regexes.semver);
  const schema = z.semver();
  expect(schema.format).toBe("semver");
  expect(schema._zod.def.format).toBe("semver");
  expect(schema._zod.def.pattern).toBe(z.regexes.semver);
  expect(z.regexes.semver.test("1.0.0-rc.1+build.123")).toBe(true);
  expect(z.regexes.semver.test("1.2.3.4")).toBe(false);
});

test("z.toJSONSchema(z.semver())", () => {
  expect(z.toJSONSchema(z.semver())).toEqual({
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "string",
    format: "semver",
    pattern: z.regexes.semver.source,
  });
});

test("z.semver types", () => {
  const schema = z.semver();
  expect(schema.parse("1.2.3")).toBe("1.2.3");
  expectTypeOf(schema).toEqualTypeOf<z.ZodCustomStringFormat<"semver">>();
  expectTypeOf<z.input<typeof schema>>().toEqualTypeOf<string>();
  expectTypeOf<z.output<typeof schema>>().toEqualTypeOf<string>();
  expectTypeOf<z.infer<typeof schema>>().toEqualTypeOf<string>();
  expectTypeOf<z.core.$ZodCustomStringFormat<"semver">>().toMatchTypeOf<z.core.$ZodStringFormatTypes>();
});
