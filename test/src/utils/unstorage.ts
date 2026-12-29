/**
 * @see https://github.com/hairyf/unstorage/blob/main/test/drivers/utils.ts
 */

import type { Driver, Storage } from "unstorage";

import { createStorage, restoreSnapshot } from "unstorage";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";

type TestContext = {
    storage: Storage;
    driver: Driver;
};

type TestOptions = {
    driver: Driver | (() => Driver);
    noKeysSupport?: boolean;
    additionalTests?: (ctx: TestContext) => void;
};

function testDriver(opts: TestOptions): void {
    const ctx = {} as TestContext;

    beforeAll(() => {
        ctx.driver =
            typeof opts.driver === "function" ? opts.driver() : opts.driver;

        ctx.storage = createStorage({
            driver: ctx.driver,
        });
    });

    afterAll(async () => {
        await (ctx.driver as Driver | undefined)?.dispose?.();
        await (ctx.storage as Storage | undefined)?.dispose();
    });

    afterEach(async () => {
        await ctx.storage.clear();
    });

    it("init", async () => {
        await restoreSnapshot(ctx.storage, {
            initial: "works",
        });
        expect(await ctx.storage.getItem("initial")).toBe("works");
        await ctx.storage.clear();
    });

    it("initial state", async () => {
        expect(await ctx.storage.hasItem("s1:a")).toBe(false);
        expect(await ctx.storage.getItem("s2:a")).toBe(null);
        expect(await ctx.storage.getKeys()).toMatchObject([]);
    });

    it("setItem", async () => {
        await ctx.storage.setItem("s1:a", "test_data");
        await ctx.storage.setItem("s2:a", "test_data");
        await ctx.storage.setItem("s3:a?q=1", "test_data");
        expect(await ctx.storage.hasItem("s1:a")).toBe(true);
        expect(await ctx.storage.getItem("s1:a")).toBe("test_data");
        expect(await ctx.storage.getItem("s3:a?q=2")).toBe("test_data");
    });

    it.skipIf(opts.noKeysSupport)("getKeys", async () => {
        await ctx.storage.setItem("s1:a", "test_data");
        await ctx.storage.setItem("s2:a", "test_data");
        await ctx.storage.setItem("s3:a?q=1", "test_data");

        const keys: string[] = await ctx.storage.getKeys();

        expect(keys.toSorted()).toMatchObject(
            ["s1:a", "s2:a", "s3:a"].toSorted(),
        );

        const prefixedKeys: string[] = await ctx.storage.getKeys("s1");
        expect(prefixedKeys.toSorted()).toMatchObject(["s1:a"].toSorted());
    });

    it.skipIf(opts.noKeysSupport)("getKeys with depth", async () => {
        await ctx.storage.setItem("depth0_0", "test_data");
        await ctx.storage.setItem("depth0:depth1:depth2_0", "test_data");
        await ctx.storage.setItem("depth0:depth1:depth2_1", "test_data");
        await ctx.storage.setItem("depth0:depth1_0", "test_data");
        await ctx.storage.setItem("depth0:depth1_1", "test_data");

        expect(
            await ctx.storage.getKeys(void 0, {
                maxDepth: 0,
            }),
        ).toMatchObject(["depth0_0"]);

        expect(
            (
                await ctx.storage.getKeys(void 0, {
                    maxDepth: 1,
                })
            ).toSorted(),
        ).toMatchObject(["depth0:depth1_0", "depth0:depth1_1", "depth0_0"]);

        expect(
            (
                await ctx.storage.getKeys(void 0, {
                    maxDepth: 2,
                })
            ).toSorted(),
        ).toMatchObject([
            "depth0:depth1:depth2_0",
            "depth0:depth1:depth2_1",
            "depth0:depth1_0",
            "depth0:depth1_1",
            "depth0_0",
        ]);
    });

    it("serialize (object)", async () => {
        await ctx.storage.setItem("/data/test.json", {
            json: "works",
        });
        expect(await ctx.storage.getItem("/data/test.json")).toMatchObject({
            json: "works",
        });
    });

    it("serialize (primitive)", async () => {
        await ctx.storage.setItem("/data/true.json", true);
        expect(await ctx.storage.getItem("/data/true.json")).toBe(true);
    });

    it("serialize (lossy object with toJSON())", async () => {
        class Test1 {
            public toJSON(): string {
                return "SERIALIZED";
            }
        }

        await ctx.storage.setItem("/data/serialized1.json", new Test1());

        expect(await ctx.storage.getItem("/data/serialized1.json")).toBe(
            "SERIALIZED",
        );

        class Test2 {
            public toJSON(): { serializedObj: string } {
                return {
                    serializedObj: "works",
                };
            }
        }

        await ctx.storage.setItem("/data/serialized2.json", new Test2());

        expect(
            await ctx.storage.getItem("/data/serialized2.json"),
        ).toMatchObject({
            serializedObj: "works",
        });
    });

    it("serialize (error for non primitives)", async () => {
        class Test {}
        await expect(
            ctx.storage.setItem("/data/badvalue.json", new Test()),
        ).rejects.toThrow("[unstorage] Cannot stringify value!");
    });

    it("raw support", async () => {
        const value: Uint8Array = new Uint8Array([1, 2, 3]);
        await ctx.storage.setItemRaw("/data/raw.bin", value);

        const rValue: ArrayBuffer | Uint8Array | null =
            await ctx.storage.getItemRaw<ArrayBuffer | Uint8Array>(
                "/data/raw.bin",
            );

        const rValueLen: number | undefined =
            rValue instanceof ArrayBuffer ? rValue.byteLength : rValue?.length;

        if (rValueLen !== value.length) {
            console.log(
                "Invalid raw value length:",
                rValue,
                "Length:",
                rValueLen,
            );
        }

        expect(rValueLen).toBe(value.length);

        const rValueBytes: Uint8Array =
            rValue instanceof ArrayBuffer
                ? new Uint8Array(rValue)
                : (rValue ?? value);

        expect(Buffer.from(rValueBytes).toString("base64")).toBe(
            Buffer.from(value).toString("base64"),
        );
    });

    // Bulk tests
    it("setItems", async () => {
        await ctx.storage.setItems([
            {
                key: "t:1",
                value: "test_data_t1",
            },
            {
                key: "t:2",
                value: "test_data_t2",
            },
            {
                key: "t:3",
                value: "test_data_t3",
            },
        ]);
        expect(await ctx.storage.getItem("t:1")).toBe("test_data_t1");
        expect(await ctx.storage.getItem("t:2")).toBe("test_data_t2");
        expect(await ctx.storage.getItem("t:3")).toBe("test_data_t3");
    });

    it("getItems", async () => {
        await ctx.storage.setItem("v3:a?q=1", "test_data_v3:a?q=1");
        await ctx.storage.setItem("v2:a", "test_data_v2:a");
        await ctx.storage.setItem("v1:a", "test_data_v1:a");

        expect(
            await ctx.storage.getItems([
                {
                    key: "v1:a",
                },
                "v2:a",
                {
                    key: "v3:a?q=1",
                },
                "v4:undefined",
            ]),
        ).toMatchObject([
            {
                key: "v1:a",
                value: "test_data_v1:a",
            },
            {
                key: "v2:a",
                value: "test_data_v2:a",
            },
            {
                key: "v3:a", // key should lose the querystring
                value: "test_data_v3:a?q=1",
            },
            {
                key: "v4:undefined",
                value: null,
            },
        ]);
    });

    it("getItem - return falsy values when set in storage", async () => {
        await ctx.storage.setItem("zero", 0);
        expect(await ctx.storage.getItem("zero")).toBe(0);

        await ctx.storage.setItem("my-false-flag", false);
        expect(await ctx.storage.getItem("my-false-flag")).toBe(false);
    });

    // TODO: Refactor to move after cleanup
    if (opts.additionalTests) {
        opts.additionalTests(ctx);
    }

    it("removeItem", async () => {
        await ctx.storage.removeItem("s1:a", false);
        expect(await ctx.storage.hasItem("s1:a")).toBe(false);
        expect(await ctx.storage.getItem("s1:a")).toBe(null);
    });

    it("clear", async () => {
        await ctx.storage.clear();
        expect(await ctx.storage.getKeys()).toMatchObject([]);
        // ensure we can clear empty storage as well: #162
        await ctx.storage.clear();
        expect(await ctx.storage.getKeys()).toMatchObject([]);
    });
}

export type { TestContext, TestOptions };
export { testDriver };
