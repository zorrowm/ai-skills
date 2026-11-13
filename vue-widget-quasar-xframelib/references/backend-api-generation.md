# Backend API Generation and Calls

优先读取并直接调用目标项目 `src/api/*.ts` 已暴露的方法，核对实际签名、返回模式和服务地址。已有方法满足需求时直接复用，不重新生成，也不新增 service、repository、composable 或 Store action 进行纯透传。Page、Widget 或确有业务状态/编排的 Store 可以直接调用生成方法。

仅在接口缺失或后端契约变化时执行下述生成流程；保留客户端与 xframelib 已有请求基础设施。目录和外部配置遵循 [Template Architecture Contract](template-architecture.md)。

## Supply the Swagger Document

Open the [WebAPI generator](https://zorrowm.github.io/service/#/webapi). Supply the backend's Swagger/OpenAPI JSON using any one of these equivalent methods:

| Input method | Action |
| --- | --- |
| JSON URL | Enter the document URL in **Swagger JSON URL**, such as `http://127.0.0.1:5139/swagger/v1/swagger.json`. Use the actual backend address. |
| JSON file | Use the file picker beside **Load or drag a JSON file** (`加载或拖拽 JSON文件`), or drag one `swagger.json` file into the JSON editor panel. |
| JSON content | Paste the complete contents of `swagger.json` into the large JSON editor panel. |

Selecting or dropping a file fills the same editor used for pasted content. The editor content takes precedence over the URL; clear it before generating from a different URL. A valid document supplied through any one method is sufficient to download the client. If a browser cannot fetch a URL because of CORS, mixed content, or backend reachability, use a locally obtained JSON file or paste its contents instead.

## Configure and Download

1. Set **SysConfig API URL configuration** (`SysConfig API URL 配置`) to the project's runtime service URL expression. The default is `Global.Config.ServiceURL.DefaultWebAPI`. This is a TypeScript property path inserted into the generated file, not the Swagger document URL or a literal HTTP address. For another backend, use its existing `Global.Config.ServiceURL` key.
2. Select **New mode, return res** (`新方式，返回 res`). The page currently defaults to **Old mode, return res.data** (`旧方式，返回 res.data`), so explicitly switch to the new option before downloading.
3. Click **Download API file (.ts)** (`下载 API 文件 (.ts)`). The current generator derives the filename from the document's `info.title`, replaces filename-unsafe characters with underscores, and falls back to `WebAPI.ts` when the title is absent.
4. Save or copy the downloaded `.ts` file into the **frontend application's** template-aligned `src/api` directory. For example, a document titled `CatalogAPI` produces `src/api/CatalogAPI.ts`. Check the diff when refreshing an existing client and keep caller imports aligned with the final filename.
5. Inspect the generated imports and exports. Preserve the shared `xframelib` request helpers and match the backend's HTTP methods, paths, parameter order, body types, and response types. Use the actual generated method names and signatures rather than inventing them.

The generated module captures its `baseURL` from the configured expression at module initialization. Ensure the frontend loads `public/SysConfig.js` into `Global.Config` before importing the API client. Check the matching service URL and existing request/authentication configuration. Add external configuration by extending the complete `public/SysConfig.js`, retaining all existing items and initialization behavior. Reuse `public/css/**` and root `index.html` unchanged; preserve the existing SysConfig loading order.

## Call the Generated TypeScript Methods

Import the existing generated exports directly through the project alias, commonly `@/api/<module>`, in a Page, Widget, or business Pinia store. Pass declared parameters and use the generated types. Keep loading state, business rules, and user-facing errors in that caller. Do not introduce an intermediate method that only forwards the generated parameters/result, or move such a wrapper into `src/service`, `src/netAPI`, `src/utils`, or a composable.

The current generator's **new mode** emits a result with this shape:

```ts
return { response, data: response?.data as GeneratedResponseType };
```

Here, `GeneratedResponseType` represents the response type inferred for that endpoint. The outer result is the generated wrapper: `res.data` is the typed endpoint response body, while `res.response` preserves the underlying request result. Do not assume the whole `res` is the business payload or an Axios response. If the backend body itself contains an envelope, follow that endpoint's schema before reading nested fields or interpreting success/error codes.

For example, **only if** the downloaded `CatalogAPI.ts` exports `getItems(pageIndex?: number, ...)` with an array response body, a caller can use:

```vue
<script setup lang="ts">
import { onMounted, ref } from "vue";
import { Global } from "xframelib";
import { getItems } from "@/api/CatalogAPI";

const items = ref<Awaited<ReturnType<typeof getItems>>["data"]>();
const loading = ref(false);

onMounted(async () => {
  loading.value = true;
  try {
    const res = await getItems(1); // Direct generated API call in the Widget.
    items.value = res.data;
  } catch {
    Global.Message.warn("列表加载失败，请重试");
  } finally {
    loading.value = false;
  }
});
</script>
```

Adapt the illustrative API name, signature, feedback helper, and response handling to the actual exports and existing project behavior; do not copy a fictional endpoint into the client. The old mode returns the endpoint body directly, so migrating an existing caller to the new mode requires checking its result handling. Preserve the shared request layer's authentication, headers, timeouts, and error behavior; avoid duplicating generated endpoints with inline `fetch`, standalone Axios clients, or handwritten URL strings in business components.

## Refresh and Verify

- When the backend contract changes, regenerate from the updated JSON using the intended mode and service URL expression; use new mode for new clients and review callers before changing an existing client mode. Keep custom business logic outside the generated file so regeneration preserves it.
- Review the generated file's imports, exported method names, parameter signatures, paths, and types, then update affected callers. Keep unrelated generated clients and `src/service` RPC output intact.
- Run the frontend project's `pnpm.cmd typecheck` and applicable formatting/lint checks. A skill-only documentation change does not require a frontend build.
- When the backend is available, exercise a suitable read-only endpoint and confirm the configured base URL, HTTP method, path/query/body mapping, authentication, and the `{ response, data }` result consumed by the UI. Check existing error/loading behavior as appropriate; report when runtime verification was unavailable.
