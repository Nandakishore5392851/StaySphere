import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

const storage = new Map<string, string>();
Object.defineProperties(Storage.prototype, {
  length: { configurable: true, get: () => storage.size },
  clear: { configurable: true, writable: true, value: () => storage.clear() },
  getItem: {
    configurable: true,
    writable: true,
    value: (key: string) => storage.get(String(key)) ?? null,
  },
  key: {
    configurable: true,
    writable: true,
    value: (index: number) => Array.from(storage.keys())[index] ?? null,
  },
  removeItem: {
    configurable: true,
    writable: true,
    value: (key: string) => storage.delete(String(key)),
  },
  setItem: {
    configurable: true,
    writable: true,
    value: (key: string, value: string) => storage.set(String(key), String(value)),
  },
});
const localStorage = Object.create(Storage.prototype) as Storage;
Object.defineProperty(window, "localStorage", { configurable: true, value: localStorage });
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: localStorage });

// jsdom has no native dialog implementation. Browser tests verify focus,
// background inertness and Escape behavior; this shim only models open/close.
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; };

afterEach(() => { cleanup(); localStorage.clear(); window.history.replaceState(null, "", "/"); });
