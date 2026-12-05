import { expect, expectTypeOf, test } from "vitest";
import * as z from "zod/v4";

test("clamps a value above the maximum", () => {
  expect(z.number().clamp(0, 10).parse(15)).toBe(10);
});

test("clamps a value below the minimum", () => {
  expect(z.number().clamp(0, 10).parse(-3)).toBe(0);
});

test("keeps values inside the inclusive range", () => {
  const schema = z.number().clamp(0, 10);
  expect([0, 5, 10].map((value) => schema.parse(value))).toEqual([0, 5, 10]);
});

test("preserves negative zero in range", () => {
  expect(Object.is(z.number().clamp(0, 10).parse(-0), -0)).toBe(true);
});

test("allows equal bounds", () => {
  const schema = z.number().clamp(4, 4);
  expect([schema.parse(-1), schema.parse(4), schema.parse(9)]).toEqual([4, 4, 4]);
});

test("rejects reversed bounds at construction", () => {
  expect(() => z.number().clamp(10, 0)).toThrow("Minimum must be less than or equal to maximum");
  expect(() => z.bigint().clamp(10n, 0n)).toThrow("Minimum must be less than or equal to maximum");
});

test("clamps bigints", () => {
  const schema = z.bigint().clamp(0n, 10n);
  expect([-3n, 5n, 15n].map((value) => schema.parse(value))).toEqual([0n, 5n, 10n]);
});

test("preserves schema input and output types", () => {
  const number = z.number().clamp(0, 10);
  const bigint = z.bigint().clamp(0n, 10n);
  expectTypeOf<z.input<typeof number>>().toEqualTypeOf<number>();
  expectTypeOf<z.output<typeof number>>().toEqualTypeOf<number>();
  expectTypeOf<z.input<typeof bigint>>().toEqualTypeOf<bigint>();
  expectTypeOf<z.output<typeof bigint>>().toEqualTypeOf<bigint>();
  expect(number.max(10).parse(15)).toBe(10);
});

test("a check after clamp sees the clamped value", () => {
  expect(z.number().clamp(0, 10).max(10).parse(15)).toBe(10);
});

test("a check before clamp sees the original value", () => {
  const result = z.number().max(10).clamp(0, 10).safeParse(15);
  expect(result.success).toBe(false);
  if (!result.success) expect(result.error.issues).toEqual([{
    origin: "number", code: "too_big", maximum: 10, inclusive: true,
    path: [], message: "Too big: expected number to be <=10",
  }]);
});

test("a failing later check sees the overwritten value", () => {
  const result = z.number().clamp(0, 3).min(5).safeParse(10);
  expect(result.success).toBe(false);
  if (!result.success) expect(result.error.issues[0]).toMatchObject({
    code: "too_small", origin: "number", minimum: 5, inclusive: true, path: [],
  });
});

test("NaN fails base validation", () => {
  const result = z.number().clamp(0, 10).safeParse(NaN);
  expect(result.success).toBe(false);
  if (!result.success) expect(result.error.issues).toEqual([{
    code: "invalid_type", expected: "number", received: "NaN", path: [],
    message: "Invalid input: expected number, received NaN",
  }]);
});

test("other invalid primitive inputs still fail base validation", () => {
  const number = z.number().clamp(0, 10);
  for (const value of [Infinity, -Infinity, "5"]) {
    const result = number.safeParse(value);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]).toMatchObject({ code: "invalid_type", expected: "number" });
  }
  const result = z.bigint().clamp(0n, 10n).safeParse(5);
  expect(result.success).toBe(false);
  if (!result.success) expect(result.error.issues[0]).toMatchObject({ code: "invalid_type", expected: "bigint" });
});

test("object fields clamp and retain error paths", () => {
  const schema = z.object({ value: z.number().clamp(0, 10) });
  expect(schema.parse({ value: 15 })).toEqual({ value: 10 });
  const result = schema.safeParse({ value: NaN });
  expect(result.success).toBe(false);
  if (!result.success) expect(result.error.issues[0]).toMatchObject({ code: "invalid_type", expected: "number", received: "NaN", path: ["value"] });
});

test("asynchronous parsing clamps", async () => {
  await expect(z.number().clamp(0, 10).parseAsync(15)).resolves.toBe(10);
});

test("classic exports a typed clamp check", () => {
  const numberCheck = z.clamp(0, 10);
  const bigintCheck = z.clamp(0n, 10n);
  expectTypeOf(numberCheck).toEqualTypeOf<z.core.$ZodCheckOverwrite<number>>();
  expectTypeOf(bigintCheck).toEqualTypeOf<z.core.$ZodCheckOverwrite<bigint>>();
  expect(z.number().check(numberCheck).parse(15)).toBe(10);
  expect(z.bigint().check(bigintCheck).parse(-1n)).toBe(0n);
});