---
title: "JS沙箱隔离的深入浅出"
description: "本文介绍前端 JS 沙箱隔离机制，先分析全局对象篡改、资源耗尽、信息窃取和 XSS 等风险，再详解 iframe + sandbox、Web Worker、Proxy + with、沙箱快照及 ShadowRealm 等实现方案，给出代码示例、逃逸风险与适用场景，并从隔离强度、性能、DOM 支持、同步执行和成熟度等维度对比选型。"
date: 2026-12-10
author: Chanko
authorUrl: /about
category: "前端"
views: 1
workflowStatus: published
published: true
locked: false
pinned: false
tags:
  - "Micro Frontends"
  - Sandbox
  - JS/TS
---



在前端，**JS沙箱（JavaScript Sandbox）** 是一种安全机制，用于隔离和限制代码的执行环境，防止不受信任的脚本访问或修改外部资源（如全局变量、DOM、本地存储等），从而避免安全风险或意外冲突。

## 沙箱作用

在一段外来的不受信任的脚本片段可能存在如下攻击：

- **全局对象篡改：** 修改`Object.prototype`、重写`fetch`、劫持`XMLHttpRequest`
- **无限循环/资源耗尽：** `while (true) {}`耗尽CPU，`new Array(10^9)`耗尽内存
- **信息窃取：** 读取`document.cookie`、访问`localStorage`、探测内网服务
- **XSS注入：** 通过`innerHTML`、`eval`等方式注入恶意脚本

通过沙箱可以实现对如上攻击代码的隔离。

## 沙箱实现方案

根据不同场景和隔离能力，有多种实现方案：

### 1. iframe + sandbox属性

iframe的`sandbox`属性是浏览器中最彻底的隔离。当带有sandbox属性时，会创一个独立的浏览器上下文，有独立的`window`、`document`、全局对象。

`sandbox`属性的可选值：

| 属性 | 作用 | 安全性 |
| --- | --- | --- |
| 无 | 禁止一切 | 最安全 |
| allow-scripts | 允许JavaScript | 安全 |
| allow-same-origin | 保留原始Origin | 危险 |
| allow-forms | 提交表单 | 中等 |
| allow-popups | 打开新窗口 | 中等 |

::danger
如果`allow-scripts`和`allow-same-origin`同时存在，此时iframe中的脚本可通过访问父页面`window`来获取父页面所有`<iframe>`，随后通过判断上下文来分辨是否为当前iframe，之后溢出自身sanbox属性即可完成沙箱逃逸。

```js
const parentDocument = window.parent.document;
const selfIframe = Array.from(parentDocument.querySelectorAll('iframe'))
  .find(node => node.contentWindow === window);

selfIframe.removeAttribute('sandbox');
selfIframe.contentWindow.location.reload();
```
::

虽iframe + sanbox属性隔强度最高，但同时也存在一部分缺点：

- iframe的创建和销毁成本较高
- 与父页面的通信仅可通过`postMessage`进行，无法像普通函数调用一样同步获取返回值，且需要对消息来源和消息格式验证

#### 代码实现

```ts [iframeSandBox.ts]
import { SandboxTimeoutError } from "./sandboxTimeoutError.js";

type ExecutionResponse =
  | { ok: true; result: unknown }
  | { ok: false; error: string };

const sandboxDocument = `<!doctype html>
<script>
  window.addEventListener("message", async function run(event) {
    const [port] = event.ports;
    if (event.source !== parent || typeof event.data !== "string" || !port) return;

    window.removeEventListener("message", run);
    const reply = port.postMessage.bind(port);

    try {
      const result = await new Function(event.data)();
      reply({ ok: true, result });
    } catch (error) {
      let message = "Code execution failed";
      try {
        message = String(error instanceof Error ? error.message : error);
      } catch {
        // Some thrown values cannot be converted to strings.
      }
      reply({ ok: false, error: message });
    }
  });
</script>`;

export class IframeSandbox {
  private readonly pending = new Set<(reason: unknown) => void>();
  private destroyed = false;

  execute(code: string, timeout = 5000): Promise<unknown> {
    if (this.destroyed) {
      return Promise.reject(new Error("IframeSandbox has been destroyed"));
    }
    if (!Number.isFinite(timeout) || timeout < 0 || timeout > 2_147_483_647) {
      return Promise.reject(new RangeError("Timeout must be between 0 and 2147483647 ms"));
    }

    return new Promise((resolve, reject) => {
      const iframe = document.createElement("iframe");
      iframe.sandbox.add("allow-scripts");
      iframe.style.display = "none";
      const { port1, port2 } = new MessageChannel();

      const cleanup = (): boolean => {
        if (!this.pending.delete(cancel)) return false;

        window.clearTimeout(timer);
        iframe.removeEventListener("load", sendCode);
        port1.close();
        port2.close();
        iframe.remove();
        return true;
      };

      const cancel = (reason: unknown): void => {
        if (cleanup()) reject(reason);
      };

      const sendCode = (): void => {
        try {
          const frameWindow = iframe.contentWindow;
          if (!frameWindow) throw new Error("IframeSandbox could not start");

          // The sandboxed document has an opaque origin.
          frameWindow.postMessage(code, "*", [port2]);
        } catch (error) {
          cancel(error);
        }
      };

      const timer = window.setTimeout(() => {
        cancel(new SandboxTimeoutError());
      }, timeout);
      this.pending.add(cancel);

      port1.onmessage = ({ data }: MessageEvent<ExecutionResponse>) => {
        if (!data.ok) {
          cancel(new Error(data.error));
        } else if (cleanup()) {
          resolve(data.result);
        }
      };
      port1.onmessageerror = () =>
        cancel(new Error("Could not read iframe result"));

      iframe.addEventListener("load", sendCode, { once: true });
      try {
        iframe.srcdoc = sandboxDocument;
        document.body.appendChild(iframe);
      } catch (error) {
        cancel(error);
      }
    });
  }

  destroy(): void {
    this.destroyed = true;
    const reason = new Error("IframeSandbox has been destroyed");
    for (const cancel of this.pending) cancel(reason);
  }

  /** Allows new executions after destroy(). Each execution creates its own iframe. */
  build(): void {
    this.destroyed = false;
  }
}
```

#### 适用场景

低代码平台的自定义脚本、代码预览平台、任何需要运行不可信第三方代码的场景。

### 2. Web Worker

Web Worker天然提供了独立的线程环境，且没用`window`、`document`，因为该种隔离来自于浏览器，所有无法通过JS来绕过。

同样，Worker所实现的沙箱也存在部分缺点：

- Worker内部无法操作DOM，意味着无法执行包含DOM操作的代码
- 同样需要通过`postMessage`进行通讯，无法同步获取返回值

#### 代码实现

::code-group
```ts [webWorkerSandbox.ts]
import { SandboxTimeoutError } from "./sandboxTimeoutError.js";
import type { WorkerExecutionRequest, WorkerExecutionResponse } from "./worker-sandbox.js";

export class WebWorkerSandbox {
  private readonly pending = new Set<(reason: unknown) => void>();
  private destroyed = false;

  execute(code: string, timeout = 5000): Promise<unknown> {
    if (this.destroyed) {
      return Promise.reject(new Error("WebWorkerSandbox has been destroyed"));
    }
    if (!Number.isFinite(timeout) || timeout < 0 || timeout > 2_147_483_647) {
      return Promise.reject(
        new RangeError("Timeout must be between 0 and 2147483647 ms"),
      );
    }

    return new Promise((resolve, reject) => {
      const deadline = performance.now() + timeout;
      const { port1, port2 } = new MessageChannel();
      let worker: Worker;
      try {
        worker = new Worker(new URL("./worker-sandbox.js", import.meta.url), {
          type: "module",
        });
      } catch (error) {
        port1.close();
        port2.close();
        reject(error);
        return;
      }

      const cleanup = (): boolean => {
        if (!this.pending.delete(cancel)) return false;

        globalThis.clearTimeout(timer);
        port1.close();
        port2.close();
        worker.terminate();
        return true;
      };

      const cancel = (reason: unknown): void => {
        if (cleanup()) reject(reason);
      };

      const onTimeout = (): void => cancel(new SandboxTimeoutError());
      const timer = globalThis.setTimeout(onTimeout, Math.max(0, deadline - performance.now()));
      this.pending.add(cancel);

      port1.onmessage = ({ data }: MessageEvent<WorkerExecutionResponse>) => {
        if (performance.now() >= deadline) {
          onTimeout();
        } else if (!data.ok) {
          cancel(new Error(data.error));
        } else if (cleanup()) {
          resolve(data.result);
        }
      };
      port1.onmessageerror = () => cancel(new Error("Could not read Worker result"));
      worker.onerror = (event) => {
        event.preventDefault();
        cancel(new Error(event.message || "Worker failed to load or execute"));
      };

      try {
        const request: WorkerExecutionRequest = { code };
        worker.postMessage(request, [port2]);
      } catch (error) {
        cancel(error);
      }
    });
  }

  destroy(): void {
    this.destroyed = true;
    const reason = new Error("WebWorkerSandbox has been destroyed");
    for (const cancel of this.pending) cancel(reason);
  }
}
```
```ts [worker-sandbox.ts]
export interface WorkerExecutionRequest {
  code: string;
}

export type WorkerExecutionResponse =
  | { ok: true; result: unknown }
  | { ok: false; error: string };

const blockedApis = ["importScripts", "fetch", "XMLHttpRequest"] as const;

function describeError(error: unknown): string {
  try {
    return String(error instanceof Error ? error.message : error);
  } catch {
    return "Worker execution failed";
  }
}

async function execute({
  data,
  ports,
}: MessageEvent<WorkerExecutionRequest>): Promise<void> {
  const [port] = ports;
  if (!port) return;

  const respond = port.postMessage.bind(port);
  const reportError = (error: unknown): void => {
    const response: WorkerExecutionResponse = {
      ok: false,
      error: describeError(error),
    };
    respond(response);
  };
  globalThis.addEventListener(
    "unhandledrejection",
    (event) => {
      event.preventDefault();
      reportError(event.reason);
    },
    { once: true },
  );

  try {
    if (typeof data?.code !== "string")
      throw new TypeError("Worker requires source code");
    
    // 限制部分API
    for (const api of blockedApis) {
      Object.defineProperty(globalThis, api, {
        value: undefined,
        writable: false,
        configurable: false,
      });
    }

    const run = new Function(
      "self",
      "globalThis",
      `"use strict";\n${data.code}`,
    );

    //隔离self与globalThis
    const result: unknown = await run(undefined, undefined);
    const response: WorkerExecutionResponse = { ok: true, result };
    respond(response);
  } catch (error) {
    reportError(error);
  }
}

globalThis.addEventListener("message", execute, { once: true });
```
::

#### 适用场景

用户提交的数据处理脚本、JSON 转换、公式计算等非 UI 逻辑的隔离执行。

### 3. with + Proxy

如果代码为“可信可疑”的或不需要iframe的硬隔离时，Proxy + with是一个较为主流的选择。其核心思想为“给代码伪造一个全局对象”。

::danger
Proxy 沙箱的隔离强度**完全取决于代理规则的完备性**。已知逃逸路径包括：

- `Symbol.unscopables` 绕过：如果 `with` 对象的 `Symbol.unscopables` 被设置为包含某个属性名，该属性会跳过 `with` 作用域，直接从外层作用域解析，从而访问到真实全局对象。修复方式是用 `Object.create(null)` 创建无原型的伪全局对象，并显式处理 `Symbol.unscopables`。

- 原型链穿透：即使 `get` 陷阱拦截了直接属性访问，`Object.getPrototypeOf`、`constructor` 链仍可能帮助代码抵达真实构造函数。

- `Function` 构造函数：如果用户代码能获取到未经代理的 Function，就可以通过 `Function('return this')()` 获取真实全局对象。
::

该种方式虽然实现较为简单且执行效率高，但同样存在缺点：

- 如果在实现上不够完善，极易发生逃逸，从而造成风险

#### 代码实现

```ts [proxySandbox.ts]
import { SandboxTimeoutError } from "./sandboxTimeoutError.js";

type Timer = ReturnType<typeof globalThis.setTimeout>;
type TimerCallback = (...args: unknown[]) => unknown;

/** Provides a scoped set of globals for trusted scripts in the host realm. */
export class ProxySandbox {
  private readonly BLOCKED = new Set([
    "eval",
    "Function",
    "importScripts",
    "XMLHttpRequest",
    "fetch",
    "WebSocket",
    "Worker",
    "navigator",
    "location",
    "document",
    "localStorage",
    "sessionStorage",
    "indexedDB",
    "cookie",
  ]);
  private readonly safeGlobals: Record<PropertyKey, unknown>;
  private readonly pending = new Set<(reason: unknown) => void>();
  private destroyed = false;

  constructor(allowedAPIs: object = {}) {
    this.safeGlobals = {
      console: { log: console.log, warn: console.warn, error: console.error },
      Math,
      Number,
      String,
      Boolean,
      Array,
      Object,
      JSON,
      Date,
      RegExp,
      Map,
      Set,
      WeakMap,
      WeakSet,
      Promise,
      Error,
      TypeError,
      RangeError,
      ReferenceError,
      SyntaxError,
      Symbol,
      Proxy,
      Reflect,
      parseInt,
      parseFloat,
      isNaN,
      isFinite,
      encodeURIComponent,
      decodeURIComponent,
      btoa,
      atob,
      structuredClone,
      ...allowedAPIs,
    };
  }

  execute(code: string, timeout = 5000): Promise<unknown> {
    if (this.destroyed) {
      return Promise.reject(new Error("ProxySandbox has been destroyed"));
    }
    if (!Number.isFinite(timeout) || timeout < 0 || timeout > 2_147_483_647) {
      return Promise.reject(new RangeError("Timeout must be between 0 and 2147483647 ms"));
    }

    return new Promise((resolve, reject) => {
      const timers = new Set<Timer>();
      const deadline = performance.now() + timeout;

      const cleanup = (): boolean => {
        if (!this.pending.delete(cancel)) return false;
        globalThis.clearTimeout(deadlineTimer);
        for (const timer of timers) globalThis.clearTimeout(timer);
        timers.clear();
        return true;
      };

      const cancel = (reason: unknown): void => {
        if (cleanup()) reject(reason);
      };
      const onTimeout = (): void => cancel(new SandboxTimeoutError());

      const finish = (settle: () => void): void => {
        if (performance.now() >= deadline) {
          onTimeout();
        } else if (cleanup()) {
          settle();
        }
      };
      const reportError = (error: unknown): void => finish(() => reject(error));

      const deadlineTimer = globalThis.setTimeout(onTimeout, timeout);
      this.pending.add(cancel);

      const globals: Record<PropertyKey, unknown> = {
        setTimeout: (
          callback: TimerCallback,
          delay = 0,
          ...args: unknown[]
        ): Timer => {
          if (typeof callback !== "function") {
            throw new TypeError("setTimeout requires a function");
          }
          if (!this.pending.has(cancel)) {
            throw new Error("ProxySandbox execution has ended");
          }

          const timer = globalThis.setTimeout(() => {
            if (!timers.delete(timer)) return;
            if (performance.now() >= deadline) {
              onTimeout();
              return;
            }
            try {
              const result = Reflect.apply(callback, scope, args);
              void Promise.resolve(result).catch(reportError);
            } catch (error) {
              reportError(error);
            }
          }, delay);
          timers.add(timer);
          return timer;
        },
        clearTimeout: (timer: Timer): void => {
          if (timers.delete(timer)) globalThis.clearTimeout(timer);
        },
        ...this.safeGlobals,
      };

      const scope = new Proxy<Record<PropertyKey, unknown>>(Object.create(null), {
        has: () => true,
        get: (target, prop) => {
          if (prop === Symbol.unscopables) return undefined;
          if (this.BLOCKED.has(String(prop))) {
            throw new ReferenceError(`"${String(prop)}" could not be used`);
          }
          if (Object.hasOwn(target, prop)) return target[prop];
          return Object.hasOwn(globals, prop) ? globals[prop] : undefined;
        },
      });

      try {
        const fn = new Function("sandbox", `with (sandbox) {\n${code}\n}`);
        const value: unknown = fn.call(scope, scope);
        void Promise.resolve(value).then(
          (result) => finish(() => resolve(result)),
          reportError,
        );
      } catch (error) {
        reportError(error);
      }
    });
  }

  destroy(): void {
    this.destroyed = true;
    const reason = new Error("ProxySandbox has been destroyed");
    for (const cancel of this.pending) cancel(reason);
  }
}
```

#### 适用场景

适合“半可信代码”，如来自内部的代码或为了隔离上下文的子应用。

### 沙箱快照

该种实现方式为Proxy沙箱的早期变体，具体的实现方式为：先记录使用`window`前的全量属性，在代码执行后，再逐一对比恢复。

在使用上，一方面全量遍历`window`性能开销大，另一方面，无法同步执行多段代码。

### ShadowRealm

ShadowRealm 是 TC39 提案（Stage 3），旨在为 JavaScript 提供语言级别的隔离执行环境。它创建一个独立的全局对象和内置对象集合，代码在同一进程中运行但无法访问外部作用域

#### 代码实现

```ts [shadowRealmSandbox.ts]
// ShadowRealm 基本用法（需要浏览器或运行时支持）
const realm = new ShadowRealm();

// 在隔离环境中执行代码
const result = realm.evaluate('1 + 2 + 3');
console.log(result); 

// 导入模块
const getValue = realm.importValue('./my-module.js', 'getValue');
const value = await getValue();
```

## 几种沙箱实现的对比

| 方案 | 隔离强度 | 性能开销 | DOM 支持 | 同步执行 | 成熟度 | 推荐场景 |
| --- | --- | --- | --- | --- | --- | --- |
| iframe + sandbox | 最强（浏览器级） | 高 | ✅ | 否（需 postMessage） |	 高 | 不可信第三方代码、代码沙盒 |
| Web Worker | 强（线程级） | 中 | ❌ | 否 | 高 |	纯计算脚本、数据处理 |
| Proxy + with | 中（依赖规则完备性） | 低 | ✅（通过代理） | ✅ |	高 |	半可信子应用、微前端 |
| ShadowRealm |	强（realm 级） |	低（理论）| ❌（无 window） | ✅ | 低（Stage 3） | 未来替代方案，暂做储备 |

## 相关知识

1. [\<iframe>：内嵌框架元素 - HTML（超文本标记语言） | MDN](https://developer.mozilla.org/zh-CN/docs/Web/HTML/Reference/Elements/iframe)

2. [MessageChannel - Web API | MDN](https://developer.mozilla.org/zh-CN/docs/Web/API/MessageChannel)

3. [Worker - Web API | MDN](https://developer.mozilla.org/zh-CN/docs/Web/API/Worker)

4. [Proxy - JavaScript | MDN](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Reference/Global_Objects/Proxy)

5. [with - JavaScript | MDN](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Reference/Statements/with)
