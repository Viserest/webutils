// Copyright (C) 2026  Seth Cooper (sethicus@proton.me)
//
// This program is free software; you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation; either version 2 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License along
// with this program; if not, see <https://www.gnu.org/licenses/>.

const PBKDF2_ITERATIONS = 100_000;

export function toBase64Url(bytes: Uint8Array): string {
	let binary = "";
	for (const byte of bytes) binary += String.fromCharCode(byte);

	return btoa(binary)
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/, "");
}

export function fromBase64Url(s: string): Uint8Array {
	const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
	const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
	const binary = atob(padded);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return bytes;
}

async function derive(
	password: string,
	salt: Uint8Array<ArrayBuffer>,
	iterations: number,
): Promise<Uint8Array<ArrayBuffer>> {
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(password),
		"PBKDF2",
		false,
		["deriveBits"],
	);
	const bits = await crypto.subtle.deriveBits(
		{ name: "PBKDF2", hash: "SHA-256", salt, iterations },
		key,
		256,
	);
	return new Uint8Array(bits);
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
	return diff === 0;
}

export async function hashPassword(password: string): Promise<string> {
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const derived = await derive(password, salt, PBKDF2_ITERATIONS);
	return [
		"pbkdf2-sha256",
		PBKDF2_ITERATIONS,
		toBase64Url(salt),
		toBase64Url(derived),
	].join("$");
}

export async function verifyPassword(
	password: string,
	stored: string,
): Promise<boolean> {
	const parts = stored.split("$");
	if (parts.length !== 4 || parts[0] !== "pbkdf2-sha256") return false;

	const iterations = Number(parts[1]);
	if (!Number.isInteger(iterations) || iterations < 1 || iterations > 1_000_000) {
		return false;
	}

	let salt: Uint8Array, expected: Uint8Array;
	try {
		salt = fromBase64Url(parts[2]!);
		expected = fromBase64Url(parts[3]!);
	} catch {
		return false;
	}

	const actual = await derive(password, salt as Uint8Array<ArrayBuffer>, iterations);
	return timingSafeEqual(actual, expected);
}

// Lets callers upgrade old hashes after a successful login
export function needsRehash(stored: string): boolean {
	const parts = stored.split("$");
	return parts[0] !== "pbkdf2-sha256" || Number(parts[1]) < PBKDF2_ITERATIONS;
}

if (import.meta.vitest) {
  const { describe, it } = import.meta.vitest;
  const assert: Chai.Assert = import.meta.vitest.assert;

  describe("toBase64Url / fromBase64Url", () => {
    it("round-trips empty bytes", () => {
      const bytes = new Uint8Array();
      assert.deepEqual(fromBase64Url(toBase64Url(bytes)), bytes);
    });

    it("round-trips bytes containing zero and high-bit values", () => {
      const bytes = new Uint8Array([0, 1, 127, 128, 255]);
      assert.deepEqual(fromBase64Url(toBase64Url(bytes)), bytes);
    });

    it("produces URL-safe Base64 without padding", () => {
      const encoded = toBase64Url(new Uint8Array([251, 255]));
      assert.match(encoded, /^[A-Za-z0-9_-]*$/);
    });
  });

  describe("hashPassword / verifyPassword", () => {
    it("hashes a password that can be verified", async () => {
      const password = "correct horse battery staple";
      const stored = await hashPassword(password);

      assert.isString(stored);
      assert.isNotEmpty(stored);
      assert.isTrue(await verifyPassword(password, stored));
    });

    it("does not verify a different password", async () => {
      const stored = await hashPassword("correct horse battery staple");

      assert.isFalse(await verifyPassword("different password", stored));
    });

    it("uses a distinct stored hash for separately hashed passwords", async () => {
      const first = await hashPassword("same password");
      const second = await hashPassword("same password");

      // This assumes hashPassword uses a fresh salt for each hash.
      assert.notEqual(first, second);
      assert.isTrue(await verifyPassword("same password", first));
      assert.isTrue(await verifyPassword("same password", second));
    });
  });

  describe("needsRehash", () => {
    it("does not request rehashing for a hash produced by the current implementation", async () => {
      const stored = await hashPassword("password");

      assert.isFalse(needsRehash(stored));
    });
  });
}
