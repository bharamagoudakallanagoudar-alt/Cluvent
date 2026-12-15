import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { bootServer, startServer } from "../startup.js";

describe("server startup database gate", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("does not listen and sets a failing exit code when the database connection fails", async () => {
    const connectionError = new Error("database unavailable");
    const listen = jest.fn();
    const logError = jest.fn();
    const setExitCode = jest.fn();

    const result = await bootServer({
      connect: async () => {
        throw connectionError;
      },
      listen,
      logError,
      setExitCode,
    });

    expect(result).toBeNull();
    expect(listen).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith("server.startup", connectionError);
    expect(setExitCode).toHaveBeenCalledWith(1);
  });

  it("starts listening only after the database connection succeeds", async () => {
    const order = [];
    const server = { listening: true };
    const listen = jest.fn(() => {
      order.push("listen");
      return server;
    });

    const result = await startServer({
      connect: async () => {
        order.push("connect");
      },
      listen,
      port: 4321,
    });

    expect(order).toEqual(["connect", "listen"]);
    expect(listen).toHaveBeenCalledWith(4321, expect.any(Function));
    expect(result).toBe(server);
  });
});
