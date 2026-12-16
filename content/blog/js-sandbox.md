---
title: "JS沙箱隔离的深入浅出"
description: "本文对比 iframe + sandbox、Web Worker、with + Proxy、沙箱快照与 ShadowRealm，说明各方案的 DOM 访问范围、网络与存储权限、超时机制和代码信任要求，并给出 TypeScript 示例。"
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

前端 **JS 沙箱（JavaScript Sandbox）** 用于限制脚本能访问的对象和能力。它常出现在两种场景中。一种是执行用户提交的代码，需要保护宿主页面和用户数据。另一种是运行可信的微前端子应用，需要减少全局变量冲突。选型前先确定代码的信任级别、它需要的权限，以及脚本失控时宿主能否中止它。

## 沙箱作用

执行不可信脚本时，需要分别考虑以下风险。

- **全局对象篡改**：脚本可以修改 `Object.prototype` 或重写 `fetch`，影响宿主及其他脚本。
- **资源耗尽**：无限循环会持续占用 CPU，反复分配并保留大量对象会消耗内存。
- **敏感数据访问与外传**：脚本能读取哪些数据、能发出哪些请求，取决于执行环境获得的权限。
- **结果处理中的 XSS**：即使脚本在隔离环境中执行，宿主把返回的字符串交给 `innerHTML` 时也可能引入 XSS。展示文本时用 `textContent`，展示 HTML 时按宿主的内容安全要求进行净化。

## 沙箱实现方案

### 示例公共代码

把下面的文件与对应示例放在同一目录，通过支持 TypeScript 和模块 Worker 的构建工具从 HTTP(S) 页面运行。导入路径中的 `.js` 对应构建后的模块。`execute()` 接收 JavaScript 函数体字符串，用 `return` 返回结果，或返回一个 Promise。以下三个 `execute()` 示例默认在 5 秒后触发超时处理，能否中止执行取决于各方案的运行环境。

```ts [sandboxShared.ts]
export class SandboxTimeoutError extends Error {
  constructor() {
    super("Sandbox execution timed out");
    this.name = "SandboxTimeoutError";
  }
}

export type ExecutionResponse =
  | { ok: true; result: unknown }
  | { ok: false; error: string };

export function isExecutionResponse(value: unknown): value is ExecutionResponse {
  if (typeof value !== "object" || value === null || !("ok" in value)) {
    return false;
  }
  if (value.ok === true) return Object.hasOwn(value, "result");
  return value.ok === false && "error" in value && typeof value.error === "string";
}
```

### 1. iframe + sandbox 属性

iframe 中的页面有自己的 `window`、`document` 和全局对象。`sandbox` 属性在这个基础上施加额外限制。写成 `sandbox=""` 会启用所有限制，逐个添加配置项可以放开相应能力。

| 配置项 | 效果 |
| --- | --- |
| 空 | 应用全部沙箱限制。页面仍可渲染，资源加载仍受浏览器和页面策略约束 |
| `allow-scripts` | 允许 iframe 中的脚本执行 |
| `allow-same-origin` | 保留文档原有的来源（origin） |
| `allow-forms` | 允许提交表单 |
| `allow-popups` | 允许打开弹窗，新页面通常会继承沙箱限制 |

::danger
嵌入内容与父页原本同源时，同时启用 `allow-scripts` 和 `allow-same-origin` 会让 iframe 中的脚本获得对父页 DOM 的同源访问权限，破坏隔离。执行用户代码时，只开启功能确实需要的权限。可以把执行页放在独立来源，并让该来源与主站凭据和存储分开。 [MDN iframe](https://developer.mozilla.org/zh-CN/docs/Web/HTML/Reference/Elements/iframe)
::

只加 `allow-scripts` 时，iframe 使用不透明来源（opaque origin）。脚本可以操作 iframe 自己的 DOM，访问父页 DOM 和依赖来源的存储会受到限制。网络连接和资源加载要由执行页的 CSP 等机制另行约束，例如用 `connect-src` 管理连接，用 `img-src` 管理图片加载。 [MDN 同源策略](https://developer.mozilla.org/zh-CN/docs/Web/Security/Defenses/Same-origin_policy) · [MDN CSP](https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Guides/CSP)

#### 消息与超时

- 父页向自己创建的 `iframe.contentWindow` 发送初始消息。由于接收方是不透明来源，`targetOrigin` 使用 `"*"`，这条消息只传任务源码和专用端口。iframe 通过 `event.source === parent` 检查发送窗口，之后通过 `MessagePort` 返回结果。宿主收到回包时再校验消息结构。面向已知且可指定来源的窗口时，发送方应指定准确的 `targetOrigin`。 [MDN postMessage](https://developer.mozilla.org/zh-CN/docs/Web/API/Window/postMessage)
- 回包使用结构化克隆。普通对象、数组等可以传输，函数和 DOM 节点会导致 `DataCloneError`，本例会把这个异常转为错误回包。 [MDN 结构化克隆](https://developer.mozilla.org/zh-CN/docs/Web/API/Web_Workers_API/Structured_clone_algorithm)
- 超时处理依赖父页的定时器。回调运行后才会移除 iframe。父页事件循环被阻塞时，清理也会延迟，所以这个方案无法承诺在截止时间强制停止同步脚本。 [HTML 事件循环](https://html.spec.whatwg.org/multipage/webappapis.html#event-loops)
- `srcdoc` 会继承父页的 CSP。示例中的内联脚本和 `new Function` 都可能被严格策略拦截。部署时可在独立执行页评估所需策略，让主站继续使用自己的 CSP。 [HTML 策略容器](https://html.spec.whatwg.org/multipage/browsers.html#policy-containers) · [MDN CSP](https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Guides/CSP)

#### 代码实现

```ts [iframeSandbox.ts]
import { isExecutionResponse, SandboxTimeoutError } from "./sandboxShared.js";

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
      const deadline = performance.now() + timeout;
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

      const onTimeout = (): void => cancel(new SandboxTimeoutError());
      const timer = window.setTimeout(onTimeout, Math.max(0, deadline - performance.now()));
      this.pending.add(cancel);

      port1.onmessage = ({ data }: MessageEvent<unknown>) => {
        if (performance.now() >= deadline) {
          onTimeout();
        } else if (!isExecutionResponse(data)) {
          cancel(new Error("Invalid iframe result"));
        } else if (!data.ok) {
          cancel(new Error(data.error));
        } else if (cleanup()) {
          resolve(data.result);
        }
      };
      port1.onmessageerror = () => cancel(new Error("Could not read iframe result"));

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

适合需要独立 DOM 的演示、代码预览或插件界面。面向用户提交的任意代码时，还要根据业务限制网络、存储和传入的数据，并单独评估资源耗尽风险。

### 2. Web Worker

Worker 有独立的执行线程和全局对象，无法直接访问页面的 `window`、`document` 或 DOM。主线程通过消息提交任务，Worker 异步回传结构化克隆结果。Worker 仍能使用浏览器提供的网络和存储 API，例如 `WebSocket` 和 `IndexedDB`。示例中的 API 黑名单和变量遮蔽只限制了少量常用入口。 [MDN Web Workers](https://developer.mozilla.org/zh-CN/docs/Web/API/Web_Workers_API/Using_web_workers)

#### 权限与超时

- 页面可以用 CSP 的 `worker-src` 控制从哪里创建 Worker。对于示例中从 HTTP(S) 加载的模块 Worker，其执行策略由 Worker 脚本响应里的 CSP 决定。部署时分别检查页面和 Worker 脚本的策略。 [MDN Worker 构造器](https://developer.mozilla.org/en-US/docs/Web/API/Worker/Worker) · [MDN Worker 的 CSP](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers#content_security_policy)
- 主线程可以在定时器触发后调用 `worker.terminate()`，即使 Worker 正在同步执行，也能从外部终止该 Worker。若主线程繁忙，发出终止指令的时间仍可能延后。 [MDN Worker.terminate()](https://developer.mozilla.org/en-US/docs/Web/API/Worker/terminate)

#### 代码实现

::code-group
```ts [webWorkerSandbox.ts]
import { isExecutionResponse, SandboxTimeoutError } from "./sandboxShared.js";
import type { WorkerExecutionRequest } from "./worker-sandbox.js";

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

      port1.onmessage = ({ data }: MessageEvent<unknown>) => {
        if (performance.now() >= deadline) {
          onTimeout();
        } else if (!isExecutionResponse(data)) {
          cancel(new Error("Invalid Worker result"));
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
import type { ExecutionResponse } from "./sandboxShared.js";

export interface WorkerExecutionRequest {
  code: string;
}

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
    const response: ExecutionResponse = {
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
    
    // 只限制这些 API 的直接访问。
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

    // 遮蔽这两个标识符，避免任务意外依赖 Worker 全局对象。
    const result: unknown = await run(undefined, undefined);
    const response: ExecutionResponse = { ok: true, result };
    respond(response);
  } catch (error) {
    reportError(error);
  }
}

globalThis.addEventListener("message", execute, { once: true });
```
::

#### 适用场景

适合可信的 JSON 转换、公式计算等非 UI 任务，尤其是希望把计算移出主线程并能随时取消的场景。接收用户输入时，优先考虑用固定的 Worker 程序处理数据或受限表达式。接受任意 JavaScript 代码时，还需要单独设计来源隔离、网络和存储权限，以及资源上限。

### 3. with + Proxy

`with` 会在名字解析时优先查询指定对象，`Proxy` 可以接管这次查询。下面的示例利用两者给可信脚本提供一组约定的全局变量，并把一部分写入留在当前执行的代理对象中。

::danger
代码与宿主在同一个环境中运行，示例还直接共享 `Object`、`Array` 等内置对象。代理能控制经由它的属性查询，脚本持有的共享引用仍然有效。**这段实现只适合可信代码的作用域管理。**
::

示例会用无原型对象保存局部变量，并显式处理影响 `with` 名字查找的 `Symbol.unscopables`。超时只能在主线程重新获得控制后被处理。`destroy()` 会拒绝正在等待的任务并清理示例注册的定时器，已经执行的副作用仍然存在。`with` 语句本身要求非严格模式，构造这段函数体还受宿主 CSP 对 `new Function` 的限制。 [MDN with](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Reference/Statements/with)

#### 代码实现

```ts [proxySandbox.ts]
import { SandboxTimeoutError } from "./sandboxShared.js";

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
  private readonly providedGlobals: Record<PropertyKey, unknown>;
  private readonly pending = new Set<(reason: unknown) => void>();
  private destroyed = false;

  constructor(allowedAPIs: object = {}) {
    this.providedGlobals = {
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
        ...this.providedGlobals,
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

适合需要减少全局变量冲突的可信子应用，以及希望给内部脚本提供约定运行上下文的工具。宿主仍需管理子应用的 DOM、事件和其他副作用。

### 4. 沙箱快照

快照方案在子应用启动前记录 `window` 自身属性及其描述符，在卸载时比较差异，尝试删除新增属性、恢复改过或删掉的属性。能否恢复取决于属性描述符，例如新增的不可配置属性无法删除。

这是浅层回滚。即使属性描述符可以恢复，属性引用指向的对象也可能已经被修改，DOM 变更、事件监听器、定时器和网络请求也需要各自清理。两个子应用在同一个 `window` 中交错运行时，一个应用的恢复动作可能覆盖另一个应用的修改。因此它更适合可信子应用串行挂载和卸载的场景。 [MDN 属性描述符](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Reference/Global_Objects/Object/getOwnPropertyDescriptor)

### 5. ShadowRealm

ShadowRealm 是 **TC39 Stage 2.7 提案**。每个 ShadowRealm 有自己的全局对象和 JavaScript 内置对象。`evaluate()` 同步执行代码，`importValue()` 异步取得另一个环境中的模块导出值。跨边界可传递原始值和包装后的可调用对象，普通对象不能直接传递。用包装后的函数提供宿主能力时，也需要明确该函数允许脚本访问什么。 [TC39 提案](https://github.com/tc39/proposal-shadowrealm) · [提案说明](https://github.com/tc39/proposal-shadowrealm/blob/main/explainer.md)

它与宿主共享进程，调用同步代码时需要等待执行完成。当前适合在已明确支持该 API 的运行时做实验。

#### 提案用法

::code-group
```js [shadowRealmSandbox.js]
if (typeof ShadowRealm !== "function") {
  throw new Error("This runtime does not support ShadowRealm");
}

const realm = new ShadowRealm();
console.log(realm.evaluate("1 + 2 + 3")); // 6

const getValue = await realm.importValue("./my-module.js", "getValue");
console.log(getValue()); // 42
```
```js [my-module.js]
export function getValue() {
  return 42;
}
```
::

## 最小调用示例

下面用 Worker 执行一段已知的计算代码。`IframeSandbox` 和 `ProxySandbox` 示例也使用同样的 `execute(code, timeout)` 调用形式。

```ts [example.ts]
import { WebWorkerSandbox } from "./webWorkerSandbox.js";

const sandbox = new WebWorkerSandbox();
try {
  const result = await sandbox.execute("return { total: 1 + 2 + 3 };", 5_000);
  console.log(result); // { total: 6 }
} finally {
  sandbox.destroy();
}
```

## 几种沙箱实现的对比

| 方案 | DOM 访问 | 网络与存储 | 超时中止 | 返回方式 | 适用场景 |
| --- | --- | --- | --- | --- | --- |
| iframe + `sandbox="allow-scripts"` | 可操作 iframe 自己的 DOM | 不透明来源限制存储，网络需要单独约束 | 父页能调度清理时移除 iframe | 异步消息 | 独立预览界面，按需隔离来源和权限 |
| Dedicated Worker | 无法直接访问页面 DOM | 保留 Worker 的网络与存储能力 | 主线程可调用 `terminate()` | 异步消息 | 可信的非 UI 计算、数据处理 |
| `with` + `Proxy` | 取决于传入的引用和能力 | 与宿主共享执行环境，代理限制部分入口 | 无法抢占宿主中的同步代码 | 同一线程执行，示例用 Promise 返回 | 可信子应用的作用域管理 |
| 沙箱快照 | 共享宿主 DOM | 共享宿主的权限 | 无法抢占宿主中的同步代码 | 取决于应用本身的接口 | 可信子应用串行挂载与卸载 |
| ShadowRealm（Stage 2.7） | 宿主能力取决于运行时及显式暴露的接口 | 取决于运行时和宿主授予的能力 | 提案没有独立的终止 API | `evaluate()` 同步，`importValue()` 异步 | 实验性语言级隔离 |

对高频任务，可以分别测量 iframe 或 Worker 的创建开销、脚本执行时间和消息复制开销。需要对不可信脚本执行硬性的 CPU 与内存配额时，应使用能强制实施这些配额的独立执行环境。