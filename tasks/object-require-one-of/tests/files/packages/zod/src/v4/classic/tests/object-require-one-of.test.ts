import { expect, expectTypeOf, test } from "vitest";
import * as z from "zod/v4";

const shape = { email: z.string().optional(), phone: z.string().optional() };

test("accepts either key and preserves the parsed output", () => {
  const schema = z.object(shape).requireOneOf(["email", "phone"]);
  expect(schema.parse({ email: "a@b.c" })).toEqual({ email: "a@b.c" });
  expect(schema.parse({ phone: "1" })).toEqual({ phone: "1" });
});

test("accepts both keys", () => {
  const schema = z.object(shape).requireOneOf(["email", "phone"]);
  expect(schema.parse({ email: "a", phone: "1" })).toEqual({ email: "a", phone: "1" });
});

test("reports the exact issue for an empty object", () => {
  const result = z.object(shape).requireOneOf(["email", "phone"]).safeParse({});
  expect(result.success).toBe(false);
  expect(result.error!.issues).toEqual([{ code: "custom", path: [], message: 'At least one of "email", "phone" is required' }]);
});

test("treats explicit undefined as absent", () => {
  const result = z.object(shape).requireOneOf(["email", "phone"]).safeParse({ email: undefined, phone: undefined });
  expect(result.success).toBe(false);
  expect(result.error!.issues).toHaveLength(1);
  expect(result.error!.issues[0].code).toBe("custom");
});

test("treats null as present when the field allows it", () => {
  const schema = z.object({ a: z.string().nullish(), b: z.string().optional() }).requireOneOf(["a", "b"]);
  expect(schema.parse({ a: null })).toEqual({ a: null });
});

test("treats other falsy values as present", () => {
  const schema = z.object({ a: z.union([z.literal(false), z.literal(0), z.literal("")]).optional() }).requireOneOf(["a"]);
  for (const value of [false, 0, ""] as const) expect(schema.parse({ a: value })).toEqual({ a: value });
});

test("checks a single key", () => {
  const schema = z.object(shape).requireOneOf(["phone"]);
  expect(schema.parse({ phone: "1" })).toEqual({ phone: "1" });
  expect(schema.safeParse({ email: "a" }).error!.issues).toEqual([{ code: "custom", path: [], message: 'At least one of "phone" is required' }]);
});

test("rejects an empty key list at definition time", () => {
  expect(() => z.object(shape).requireOneOf([])).toThrow();
});

test("honors key order in the message", () => {
  const result = z.object(shape).requireOneOf(["phone", "email"]).safeParse({});
  expect(result.error!.issues[0].message).toBe('At least one of "phone", "email" is required');
});

test("prefixes the object issue path when nested", () => {
  const schema = z.object({ contact: z.object(shape).requireOneOf(["email", "phone"]) });
  expect(schema.safeParse({ contact: {} }).error!.issues).toEqual([{ code: "custom", path: ["contact"], message: 'At least one of "email", "phone" is required' }]);
});

test("reports a continuable field issue before the object issue", () => {
  const schema = z.object({ ...shape, name: z.string().min(2) }).requireOneOf(["email", "phone"]);
  const issues = schema.safeParse({ name: "x" }).error!.issues;
  expect(issues).toHaveLength(2);
  expect(issues[0]).toMatchObject({ code: "too_small", path: ["name"] });
  expect(issues[1]).toEqual({ code: "custom", path: [], message: 'At least one of "email", "phone" is required' });
});

test("does not run the check after an aborting field issue", () => {
  const schema = z.object({ ...shape, name: z.string() }).requireOneOf(["email", "phone"]);
  const issues = schema.safeParse({ name: 1 }).error!.issues;
  expect(issues).toHaveLength(1);
  expect(issues[0]).toMatchObject({ code: "invalid_type", path: ["name"] });
});

test("rejects non-object input normally", () => {
  const result = z.object(shape).requireOneOf(["email"]).safeParse(null);
  expect(result.error!.issues).toHaveLength(1);
  expect(result.error!.issues[0]).toMatchObject({ code: "invalid_type", path: [] });
});

test("accepts custom messages", () => {
  for (const params of ["choose one", { error: "choose one" }, { message: "choose one" }]) {
    const result = z.object(shape).requireOneOf(["email", "phone"], params).safeParse({});
    expect(result.error!.issues).toEqual([{ code: "custom", path: [], message: "choose one" }]);
  }
});

test("checks parsed values and preserves normal object output", () => {
  const schema = z.object({ a: z.string().default("default"), b: z.string().optional() }).requireOneOf(["a", "b"]);
  expect(schema.parse({ extra: true })).toEqual({ a: "default" });
});

test("returns a new object schema without changing its original", () => {
  const original = z.object(shape);
  const checked = original.requireOneOf(["email", "phone"]);
  expect(original.parse({})).toEqual({});
  expect(checked.safeParse({}).success).toBe(false);
  expect(checked.shape.email).toBe(original.shape.email);
});

test("preserves input and output types and checks shape keys", () => {
  const original = z.object(shape);
  const keys = ["email", "phone"] as const;
  const checked = original.requireOneOf(keys);
  expectTypeOf<z.input<typeof checked>>().toEqualTypeOf<z.input<typeof original>>();
  expectTypeOf<z.output<typeof checked>>().toEqualTypeOf<z.output<typeof original>>();
  if (false) {
    // @ts-expect-error unknown keys are rejected
    original.requireOneOf(["missing"]);
  }
  expect(checked.safeParse({}).success).toBe(false);
});