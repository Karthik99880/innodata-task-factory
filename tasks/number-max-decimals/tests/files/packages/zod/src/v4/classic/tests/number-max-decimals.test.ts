import { expect, expectTypeOf, test } from "vitest";
import * as z from "zod/v4";

test("accepts values within the limit", () => {
  const schema = z.number().maxDecimals(2);
  expect(schema.parse(1.23)).toBe(1.23);
  expect(schema.parse(1.2)).toBe(1.2);
});

test("rejects values beyond the limit", () => {
  expect(z.number().maxDecimals(2).safeParse(1.234).success).toBe(false);
});

test("reports the root issue", () => {
  const result = z.number().maxDecimals(2).safeParse(1.234);
  expect(result.success).toBe(false);
  expect(result.error!.issues).toEqual([{ code: "custom", path: [], params: { maxDecimals: 2 }, message: "Number must have at most 2 decimal places" }]);
});

test("reports the nested path", () => {
  const result = z.object({ values: z.array(z.number().maxDecimals(1)) }).safeParse({ values: [1.23] });
  expect(result.error!.issues).toEqual([{ code: "custom", path: ["values", 0], params: { maxDecimals: 1 }, message: "Number must have at most 1 decimal places" }]);
});

test("accepts integers and positive exponents", () => {
  const schema = z.number().maxDecimals(0);
  for (const value of [0, -0, 12, -12, 1e21]) expect(schema.parse(value)).toBe(value);
});

test("zero places rejects fractions", () => {
  expect(z.number().maxDecimals(0).safeParse(-0.1).success).toBe(false);
});

test("distinguishes floating point results", () => {
  const schema = z.number().maxDecimals(2);
  expect(schema.parse(0.3)).toBe(0.3);
  expect(schema.safeParse(0.1 + 0.2).success).toBe(false);
});

test("counts negative exponents", () => {
  expect(z.number().maxDecimals(7).parse(1e-7)).toBe(1e-7);
  expect(z.number().maxDecimals(6).safeParse(1e-7).success).toBe(false);
});

test("counts coefficient digits with exponents", () => {
  expect(z.number().maxDecimals(9).parse(1.23e-7)).toBe(1.23e-7);
  expect(z.number().maxDecimals(8).safeParse(1.23e-7).success).toBe(false);
});

test("handles negative numbers symmetrically", () => {
  const schema = z.number().maxDecimals(2);
  expect(schema.parse(-1.23)).toBe(-1.23);
  expect(schema.safeParse(-1.234).success).toBe(false);
});

test("rejects invalid limits at definition", () => {
  for (const n of [-1, 1.5, NaN, Infinity, -Infinity]) expect(() => z.number().maxDecimals(n)).toThrow();
});

test("accepts a string custom message", () => {
  const result = z.number().maxDecimals(2, "too precise").safeParse(1.234);
  expect(result.error!.issues[0]).toMatchObject({ code: "custom", params: { maxDecimals: 2 }, message: "too precise" });
});

test("accepts object custom messages", () => {
  for (const params of [{ error: "custom error" }, { message: "custom error" }]) {
    expect(z.number().maxDecimals(2, params).safeParse(1.234).error!.issues[0].message).toBe("custom error");
  }
});

test("preserves number type errors", () => {
  const schema = z.number().maxDecimals(2);
  for (const value of ["1.23", null, NaN, Infinity, -Infinity]) {
    const result = schema.safeParse(value);
    expect(result.error!.issues).toHaveLength(1);
    expect(result.error!.issues[0].code).toBe("invalid_type");
  }
});

test("composes checks in order", () => {
  const schema = z.number().maxDecimals(2).min(10);
  const result = schema.safeParse(1.234);
  expect(result.error!.issues.map((issue) => issue.code)).toEqual(["custom", "too_small"]);
});

test("preserves input and output types", () => {
  const schema = z.number().maxDecimals(2).min(0);
  expect(schema.parse(1.23)).toBe(1.23);
  expectTypeOf<z.input<typeof schema>>().toEqualTypeOf<number>();
  expectTypeOf<z.output<typeof schema>>().toEqualTypeOf<number>();
});