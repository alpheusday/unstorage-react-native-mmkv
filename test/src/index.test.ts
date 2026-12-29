import type { Configuration, MMKV } from "react-native-mmkv";

import { mmkvDriver } from "unstorage-react-native-mmkv";
import { afterEach, describe, vi } from "vitest";

import { testDriverCustom } from "#/utils/custom";
import { testDriver } from "#/utils/unstorage";

type StoredValue = string | ArrayBuffer;

class MockMMKV {
    private readonly data: Map<string, StoredValue> = new Map<
        string,
        StoredValue
    >();

    private readonly listeners: Set<(key: string) => void> = new Set<
        (key: string) => void
    >();

    public contains(key: string): boolean {
        return this.data.has(key);
    }

    public getString(key: string): string | undefined {
        const value: StoredValue | undefined = this.data.get(key);

        if (typeof value === "string") {
            return value;
        }

        return void 0;
    }

    public getBuffer(key: string): ArrayBuffer | undefined {
        const value: StoredValue | undefined = this.data.get(key);

        if (value instanceof ArrayBuffer) {
            return value;
        }

        return void 0;
    }

    public set(
        key: string,
        value: boolean | string | number | ArrayBuffer,
    ): void {
        if (typeof value === "string" || value instanceof ArrayBuffer) {
            this.data.set(key, value);
        } else {
            this.data.set(key, String(value));
        }

        for (const listener of this.listeners) {
            listener(key);
        }
    }

    public remove(key: string): boolean {
        const existed: boolean = this.data.has(key);

        this.data.delete(key);

        for (const listener of this.listeners) {
            listener(key);
        }

        return existed;
    }

    public getAllKeys(): string[] {
        return [...this.data.keys()];
    }

    public clearAll(): void {
        this.data.clear();
    }

    public addOnValueChangedListener(cb: (key: string) => void): {
        remove: () => void;
    } {
        this.listeners.add(cb);

        return {
            remove: (): void => {
                this.listeners.delete(cb);
            },
        };
    }
}

type ReactNativeMmkv = {
    createMMKV: (configuration?: Configuration) => MMKV;
};

vi.mock(import("react-native-mmkv"), (): ReactNativeMmkv => {
    return {
        createMMKV: (): MMKV => new MockMMKV() as unknown as MMKV,
    };
});

describe("drivers: react-native-mmkv", (): void => {
    afterEach((): void => {
        vi.resetAllMocks();
    });

    testDriver({
        driver: mmkvDriver({
            id: "test",
        }),
    });
});

describe("drivers: react-native-mmkv (custom)", (): void => {
    afterEach((): void => {
        vi.resetAllMocks();
    });

    testDriverCustom({
        driver: mmkvDriver({
            id: "custom-test",
        }),
    });
});
