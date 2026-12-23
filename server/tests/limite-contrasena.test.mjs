// S1 y S2 (cuenta-y-cabeceras): cambiar la contraseña y borrar la cuenta comparten un límite de fallos.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { api, bcrypt, connected, loginAs, VALID_PASSWORD } from "./helpers.mjs";

beforeAll(connected);
afterEach(() => vi.restoreAllMocks());

const NEW_PASSWORD = "Password2";
const WRONG = { errorMessage: "La contraseña actual no es correcta" };
const BLOCKED = { errorMessage: "Demasiados intentos con la contraseña. Inténtalo de nuevo más tarde." };
const WINDOW = 15 * 60_000;

const change = (auth, body) => api().patch("/api/auth/password").set("Authorization", auth).send(body);
const remove = (auth, body) => api().delete("/api/auth/me").set("Authorization", auth).send(body);
const verify = (auth) => api().get("/api/auth/verify").set("Authorization", auth);
const valid = { passwordActual: VALID_PASSWORD, passwordNueva: NEW_PASSWORD };
const expectRes = (res, status, body) => {
  expect(res.status).toBe(status);
  expect(res.body).toEqual(body);
};
// the cost of the hash does not matter here
const cheapHash = () => vi.spyOn(bcrypt, "genSalt").mockResolvedValue(bcrypt.genSaltSync(4));

describe("wrong passwords share 10 failures per user in 15 minutes", () => {
  it("counts both routes, blocks both before bcrypt and frees up after 15 minutes", async () => {
    cheapHash();
    const start = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(start);
    const { auth: first } = await loginAs();
    const { auth: neighbour } = await loginAs({ username: "luis" });
    let auth = first;
    for (let i = 0; i < 5; i++) {
      expectRes(await change(auth, { ...valid, passwordActual: "Wrong1234" }), 403, WRONG);
      expectRes(await remove(auth, { password: "Wrong1234" }), 403, WRONG);
      // a success in between neither counts nor clears the failures
      if (i === 3) {
        const res = await change(auth, valid);
        expect(res.status).toBe(200);
        auth = `Bearer ${res.body.authToken}`;
      }
    }

    const compare = vi.spyOn(bcrypt, "compare");
    expectRes(await change(auth, { passwordActual: NEW_PASSWORD, passwordNueva: "Password3" }), 429, BLOCKED);
    expectRes(await remove(auth, { password: NEW_PASSWORD }), 429, BLOCKED);
    expect(compare).not.toHaveBeenCalled();
    expect((await verify(auth)).status).toBe(200);
    expectRes(await change(neighbour, { ...valid, passwordActual: "Wrong1234" }), 403, WRONG);

    clock.mockReturnValue(start + WINDOW - 1);
    expectRes(await remove(auth, { password: NEW_PASSWORD }), 429, BLOCKED);
    clock.mockReturnValue(start + WINDOW);
    expectRes(await remove(auth, { password: NEW_PASSWORD }), 200, { message: "Cuenta borrada" });
  });

  it("simultaneous failures never pass the limit", async () => {
    const { auth } = await loginAs();
    const compare = vi.spyOn(bcrypt, "compare");
    const responses = await Promise.all(Array.from({ length: 24 }, (_, i) =>
      i % 2 ? remove(auth, { password: "Wrong1234" }) : change(auth, { ...valid, passwordActual: "Wrong1234" })));

    expect(responses.filter((r) => r.status === 403)).toHaveLength(10);
    responses.filter((r) => r.status !== 403).forEach((r) => expectRes(r, 429, BLOCKED));
    expect(compare).toHaveBeenCalledTimes(10);
  });

  it("an unexpected error does not count", async () => {
    const { auth } = await loginAs();
    const compare = vi.spyOn(bcrypt, "compare").mockRejectedValue(new Error("down"));
    for (let i = 0; i < 6; i++) {
      expect((await change(auth, valid)).status).toBe(500);
      expect((await remove(auth, { password: VALID_PASSWORD })).status).toBe(500);
    }
    compare.mockRestore();
    expect((await change(auth, valid)).status).toBe(200);
  });
});
