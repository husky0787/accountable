# 實作計畫：登入驗證、全域搜尋與使用者選單（`multi-user`）

本計畫依據 [intent.md](intent.md)、[docs/spec.md](../../spec.md) 及受影響的 `docs/specs/` 領域規格檔撰寫，並將變更拆分為三個依序交付的階段（階段一：登入驗證、資料庫、歸屬與部署；階段二：全域搜尋；階段三：使用者選單與 `System` 主題），同時以「零檔案重疊」原則劃分各部分（Parts），使每個部分皆可交由不同代理獨立開發而不互改同一個檔案。

---

## 變更的檔案（Files that change）

> **零重疊所有權原則**：下方每一個檔案路徑只屬於唯一一個部分（Part），任何兩個部分都不會編輯相同檔案。為了避免跨階段在入口檔產生衝突，設計上採用三個明確邊界：
> 1. `backend/main.py` 透過 `getattr(backend.crm, "EXTRA_ROUTERS", ())` 掛載後續擴充路由，讓搜尋模組僅修改 `backend/crm/__init__.py` 而不碰 `backend/main.py`。
> 2. `frontend/src/api.ts` 匯出共用的 `apiRequest` 與 `toQuery`，讓搜尋模組在自己的 `frontend/src/features/search/searchApi.ts` 呼叫 API，不碰 `api.ts`。
> 3. 登入、搜尋與使用者選單各自擁有獨立的版面樣式檔（全面重用 `frontend/src/theme.css` 集中定義的 CSS Token，不寫死色碼）；唯一會由多階段匯合的頂部列與主測試接線檔集中歸屬單一專責部分（**Part S**）。

### 新增相依套件與理由

依 [intent.md](intent.md) 限制與 [TECH_STACK.md](../../TECH_STACK.md)「選用成熟套件、不重造輪子、不寫原始 SQL」原則，本次僅新增以下必要相依套件：

- **後端（`pyproject.toml` 與 `uv.lock`）**：
  - `psycopg[binary]>=3.2.0`：SQLAlchemy Core 連線 Supabase Postgres 所需的現代 Postgres 驅動程式；使用預編譯輪檔（`binary`）確保 Windows、macOS 與 Render Linux 環境皆無須本機 `libpq` 編譯工具。
  - `alembic>=1.14.0`：SQLAlchemy 官方版本化資料庫 migration 工具，原生支援 Postgres 與 SQLite `render_as_batch=True`（欄位變更無須手寫原始 `ALTER TABLE` SQL），並能於 FastAPI 啟動時以程式化方式自動執行。
  - `PyJWT[crypto]>=2.10.0`：驗證 Supabase Auth JWT（透過快取的 `{SUPABASE_URL}/auth/v1/.well-known/jwks.json` 進行 ES256／RS256 非對稱本地驗簽，驗證簽章、`iss`、`aud` 與 `exp`），並用於離線測試驗證模式的本機 HS256 token 簽發與驗證，避免自行實作加密或 JWT 解析。
  - `python-dotenv>=1.0.1`：原已作為 `uvicorn[standard]` 的間接相依套件存在於 `uv.lock`；顯式宣告於 `pyproject.toml`，讓 `backend/config.py` 在非測試啟動時直接載入 `.env` 中的設定。
- **前端（`frontend/package.json` 與 `package-lock.json`）**：
  - `@supabase/supabase-js`：官方 Supabase Auth 用戶端，直接處理 Email／密碼登入（`signInWithPassword`）、Session 持久化、Access Token 自動續期、跨分頁狀態同步與登出（`signOut`）。在測試驗證模式（`mode: "test"`）下完全不建立也不呼叫此用戶端。

### Part 1.1：後端資料庫、Migrations 與範例資料（階段一）

- `pyproject.toml`（修改）：新增 `psycopg[binary]`、`alembic`、`PyJWT[crypto]` 與 `python-dotenv` 相依宣告。
- `uv.lock`（修改）：同步鎖定後端相依套件版本。
- `alembic.ini`（新增）：Alembic 設定檔，指向 `backend/migrations`。
- `backend/config.py`（新增）：統一讀取 `DATABASE_URL`、`SUPABASE_URL`、`SUPABASE_PUBLISHABLE_KEY`、`ACCOUNTABLE_TEST_AUTH` 與 `ACCOUNTABLE_IGNORE_DOTENV`。僅在非測試模式下才載入專案根目錄 `.env`；測試模式下完全略過 `.env`。
- `backend/db.py`（修改）：
  - 四張核心資料表（`organizations`、`contacts`、`deals`、`activities`）新增 `created_by` 與 `updated_by`（`String(255)`，`nullable=False`）。
  - 依序選用 `ACCOUNTABLE_DB_PATH` → `DATABASE_URL` → 預設本機 SQLite；將 `postgres://` 與 `postgresql://` 自動正規化為 `postgresql+psycopg://`，Postgres 引擎啟用 `pool_pre_ping=True`。
  - SQLite 連線事件掛載 `PRAGMA foreign_keys=ON` 與支援 Unicode 的 Python `LOWER` 函式；提供跨 SQLite／Postgres 行為一致且跳脫 `\`、`%`、`_` 的 `case_insensitive_contains` 與 `case_insensitive_sort_key` 查詢輔助函式。
  - 提供 `run_migrations(engine)`（將現有 `Connection` 交給 Alembic 執行至 `head`，若遇舊有未版本化的本機 SQLite 則安全對齊後升級至 `0002`）。
- `backend/migrations/env.py`（新增）：Alembic 執行環境，接收呼叫端傳入之 `Connection`、為 SQLite 啟用 `render_as_batch=True`，並保持簡潔以符合 `ruff`、`ty` 與測試覆蓋率要求。
- `backend/migrations/script.py.mako`（新增）：Alembic migration 檔案範本。
- `backend/migrations/versions/0001_initial_schema.py`（新增）：建立初始四張核心資料表（`organizations`、`contacts`、`deals`、`activities`）。
- `backend/migrations/versions/0002_add_attribution_columns.py`（新增）：以 SQLite／Postgres 皆相容的 batch 操作為四張資料表新增 `created_by` 與 `updated_by`（`String(255)`，`nullable=False`，預設值 `Sample data`）。
- `backend/seed.py`（修改）：改用 `run_migrations(engine)` 初始化結構，並為所有預先載入的範例 organizations、contacts、deals 與 activities 寫入 `created_by="Sample data"` 與 `updated_by="Sample data"`。
- `backend/tests/test_migrations_and_db.py`（新增）：測試 migrations 冪等性、從 `0001` 升級至 `0002`、Postgres URL 正規化、跨大小寫與 `%`/`_` 跳脫查詢，以及測試模式忽略 `.env` 的行為。

### Part 1.2：後端登入驗證模組（階段一）

- `backend/auth.py`（新增）：
  - 定義 `AuthenticatedUser`（`id`、`email`、`display_name`）與顯示名稱解析函式：依序取 `user_metadata.display_name` → `user_metadata.full_name` → `user_metadata.name` → `email`。
  - Supabase 驗證模式：解析 `Authorization: Bearer <token>`，使用 `PyJWT[crypto]` 搭配快取的 `{SUPABASE_URL}/auth/v1/.well-known/jwks.json` 驗證非對稱 JWT（簽章、`iss`、`aud="authenticated"`、`exp`）；若專案使用舊版 HS256 token，則以 `apikey: SUPABASE_PUBLISHABLE_KEY` 搭配標準函式庫 `urllib.request`（設逾時）向 `GET {SUPABASE_URL}/auth/v1/user` 驗證。
  - 離線測試驗證模式：僅在明確設定 `ACCOUNTABLE_TEST_AUTH=1` 時啟用，使用行程內暫態密鑰簽發與驗證本機 HS256 JWT，絕不連線 Supabase；缺少 `.env` 時絕不自動降級啟用。
  - 提供 FastAPI 依賴 `get_current_user`（未帶或無效／過期 token 回傳 `401`），以及 `router`：`GET /api/auth/config`（公開端點）與 `POST /api/auth/test-login`（僅測試模式有效，正式模式回傳 `404`）。
- `backend/tests/test_auth.py`（新增）：測試公開端點、缺失／無效／過期／竄改 token 回傳 `401`、本地臨時非對稱金鑰對模擬 JWKS 驗簽、HS256 `/auth/v1/user` 退回模擬測試、四層顯示名稱解析順序，以及非測試模式 `POST /api/auth/test-login` 回傳 `404`。

### Part 1.3：後端 CRM 路由保護與歸屬寫入（階段一）

- `backend/crm/organizations.py`（修改）：全端點加上 `Depends(get_current_user)`；新增／更新依驗證使用者寫入 `created_by`／`updated_by`（忽略請求夾帶歸屬欄位）；所有回應（含關聯清單）序列化 `created_by`／`updated_by`；刪除解除關聯時不覆寫關聯 contacts／deals 的 `updated_by`；列表搜尋改用 `case_insensitive_contains`。
- `backend/crm/contacts.py`（修改）：全端點加上 `Depends(get_current_user)`；寫入並序列化 `created_by`／`updated_by`；刪除解除關聯時不覆寫關聯 deals／activities 的 `updated_by`；列表搜尋改用 `case_insensitive_contains`。
- `backend/crm/deals.py`（修改）：全端點加上 `Depends(get_current_user)`；`POST`、`PUT` 與 `PATCH /api/deals/{id}/move` 依規則寫入 `created_by`／`updated_by` 並將操作者傳給 `log_stage_change`；列表搜尋改用 `case_insensitive_contains`。
- `backend/crm/activities.py`（修改）：全端點加上 `Depends(get_current_user)`；新增、編輯、切換跟進完成狀態與 `log_stage_change` 寫入歸屬；`serialize_activity` 輸出 `created_by` 與 `updated_by`。
- `backend/crm/dashboard.py`（修改）：加上 `Depends(get_current_user)`；確認 `recent_activities` 與 `follow_ups` 透過 `serialize_activity` 包含 `created_by`／`updated_by`。
- `backend/tests/conftest.py`（修改）：在 `pytest_configure` 強制設定 `ACCOUNTABLE_TEST_AUTH=1`、`ACCOUNTABLE_IGNORE_DOTENV=1` 並清除 `DATABASE_URL`／`SUPABASE_URL`／`SUPABASE_PUBLISHABLE_KEY`；預設 `client`／`seeded_client` 附帶測試使用者驗證標頭，另提供 `unauthenticated_client` 與多使用者 `auth_headers_for(email, display_name)` fixture。
- `backend/tests/test_seed_and_health.py`（修改）：驗證 `/api/health` 公開可存取、所有受保護 CRM 路由未登入皆回傳 `401`，以及範例資料皆標示 `Sample data`。
- `backend/tests/test_organizations.py`（修改）：驗證新增／編輯歸屬、第二位使用者修改不覆寫 `created_by`、忽略請求偽造欄位、刪除解除關聯保留關聯紀錄 `updated_by`。
- `backend/tests/test_contacts.py`（修改）：驗證聯絡人歸屬與刪除解除關聯保留 `updated_by`。
- `backend/tests/test_deals_and_pipeline.py`（修改）：驗證交易建立／編輯／拖曳移動歸屬，以及自動 `stage_change` 活動歸屬給執行移動的使用者。
- `backend/tests/test_activities.py`（修改）：驗證手動活動建立、編輯與跟進勾選切換的歸屬更新。
- `backend/tests/test_dashboard.py`（修改）：驗證未登入回傳 `401` 及回應活動項目包含 `created_by`／`updated_by`。

### Part 1.4：後端應用入口、靜態前端託管、Render 部署與腳本（階段一）

- `backend/main.py`（修改）：
  - lifespan 載入設定、呼叫 `run_migrations(db_engine)`，必要時執行 `seed_if_empty(db_engine)`。
  - 掛載 `auth_router`、既有五大 CRM 路由，以及 `getattr(backend.crm, "EXTRA_ROUTERS", ())` 供後續階段無衝突掛載搜尋路由。
  - 當 `frontend/dist` 存在時，提供靜態資源與非 `/api` 的 SPA `index.html` 退回路由，並確保任何未知 `/api/*` 路徑一律回傳 `404` JSON 而非 `index.html`。
- `render.yaml`（新增）：描述 Render 免費方案單一 Web Service（建置後端套件與 `frontend/dist`、啟動 `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`、`healthCheckPath: /api/health`，並以 `sync: false` 宣告 `DATABASE_URL`、`SUPABASE_URL`、`SUPABASE_PUBLISHABLE_KEY`，不寫入任何實際值）。
- `package.json`（修改）：新增 `build`（建置 `frontend/dist`）、`start`（以單一 FastAPI 行程模擬 Render 啟動並連線 `.env` 中的 Supabase）與 `dev:test-auth`（供 `ui-check` 離線啟動）。
- `scripts/dev-test-auth.mjs`（新增）：以隔離暫存 SQLite、`ACCOUNTABLE_TEST_AUTH=1` 與 `ACCOUNTABLE_IGNORE_DOTENV=1` 啟動前後端開發伺服器，清除任何 Supabase 環境變數。
- `scripts/test.mjs`（修改）：強制刪除 `DATABASE_URL`、`SUPABASE_URL`、`SUPABASE_PUBLISHABLE_KEY` 並設定 `ACCOUNTABLE_TEST_AUTH=1`、`ACCOUNTABLE_IGNORE_DOTENV=1`，確保 `npm test` 與 `npm run check` 在有無 `.env` 情況下皆完全離線。
- `playwright.config.ts`（修改）：後端 `webServer` 清除 `DATABASE_URL`、`SUPABASE_URL`、`SUPABASE_PUBLISHABLE_KEY` 並啟用 `ACCOUNTABLE_TEST_AUTH=1` 與 `ACCOUNTABLE_IGNORE_DOTENV=1`；設定 `setup` 專案（`e2e/auth.setup.ts`）將登入後狀態寫入系統暫存目錄的 `storageState`，供既有 E2E 測試直接以已登入狀態執行。
- `.agents/agents/ui-check.md`（修改）：更新檢驗說明，涵蓋離線測試驗證登入流程、登入畫面檢視、頂部搜尋下拉清單、使用者縮寫選單（`Light`／`Dark`／`System` 與 `Sign out`）以及詳細頁與時間軸歸屬檢驗。
- `backend/tests/test_spa_serving.py`（新增）：以暫存 `dist` 目錄測試靜態檔回應、SPA 深層路由退回 `index.html`，以及未知 `/api/*` 回傳 `404` JSON。

### Part 1.5：前端登入驗證、API 用戶端與登入畫面（階段一）

- `frontend/package.json`（修改）：新增 `@supabase/supabase-js`。
- `package-lock.json`（修改）：同步鎖定前端相依套件版本。
- `frontend/src/api.ts`（修改）：
  - 匯出共用 `apiRequest` 與 `toQuery`（支援 `AbortSignal`），供搜尋等獨立模組共用而不需再編輯 `api.ts`。
  - 請求自動附帶 `Authorization: Bearer <token>`（透過可註冊的 token getter）；收到 `401` 時觸發已註冊的未授權回呼以清除本地 session。
  - 為 `Organization`、`Contact`、`Deal` 與 `Activity` 型別新增 `created_by` 與 `updated_by`。
  - 新增 `api.auth.config()` 與 `api.auth.testLogin()`。
- `frontend/src/api.test.ts`（修改）：測試 Bearer token 標頭自動附加、`401` 觸發未授權回呼，以及 `api.auth.config`／`testLogin` 請求。
- `frontend/src/features/auth/authClient.ts`（新增）：呼叫 `GET /api/auth/config` 決定模式；正式模式建立並封裝 `@supabase/supabase-js` 用戶端；測試模式呼叫 `POST /api/auth/test-login` 並管理本機 session（絕不呼叫 Supabase）；提供顯示名稱解析與 1–2 碼縮寫產生函式 `getUserInitials`。
- `frontend/src/features/auth/AuthContext.tsx`（新增）：實作 `AuthProvider` 與 `useAuth` hook，管理 `loading`／`authenticated`／`unauthenticated`、當前 `user`、`signIn`、`signOut`，並掛鉤 `api.ts` 的 token provider 與 `401` 自動登出處理。
- `frontend/src/features/auth/SignInPage.tsx`（新增）：依品牌指南實作 Editorial Calm 登入畫面（**Accountable** 字標與 *Calm daily sales ledger* 標語、無外框線置中圓角卡片、`Email`／`Password`、`Sign in`／`Signing in...`、Raspberry 淡底行內錯誤訊息且保留已輸入 Email；不含註冊／OAuth／重設密碼連結）。
- `frontend/src/features/auth/SignInPage.css`（新增）：登入畫面排版樣式，僅引用 `theme.css` 色彩 Token。
- `frontend/src/features/auth/authClient.test.ts`（新增）：測試顯示名稱四層退回順序、多字／單字／Email 縮寫產生規則、測試模式登入與登出，以及 Supabase 模式委派（純 mock，零網路連線）。
- `frontend/src/features/auth/SignInPage.test.tsx`（新增）：測試表單驗證、登入提交、停用中狀態、錯誤顯示不清空 Email，以及確認無註冊／第三方登入元素。
- `frontend/src/App.tsx`（修改）：以 `AuthProvider` 包覆應用；未登入時對任何網址皆渲染 `SignInPage`（不渲染 `Layout` App Shell）；登入後保留原請求網址（未知網址才導向 `/` Dashboard）。

### Part 1.6：前端紀錄與活動歸屬呈現（階段一）

- `frontend/src/features/organizations/OrganizationDetailPage.tsx`（修改）：於 `Account details` 卡片顯示 `Added by`（`org.created_by`）與 `Last updated by`（`org.updated_by`）。
- `frontend/src/features/contacts/ContactDetailPage.tsx`（修改）：於 `Contact details` 卡片顯示 `Added by`（`contact.created_by`）與 `Last updated by`（`contact.updated_by`）。
- `frontend/src/features/deals/DealDetailPage.tsx`（修改）：於 `Deal summary` 顯示 `Added by`（`deal.created_by`）與 `Last updated by`（`deal.updated_by`）。
- `frontend/src/components/Timeline.tsx`（修改）：於每筆時間軸項目的 metadata 列顯示新增者（`item.created_by`，範例資料顯示 `Sample data`）。
- `frontend/src/components/Timeline.test.tsx`（修改）：補齊測試資料的歸屬欄位並驗證每筆時間軸項目呈現新增者。
- `frontend/src/features/organizations/OrganizationsPage.test.tsx`（修改）：補齊測試資料並驗證 `OrganizationDetailPage` 顯示 `Added by` 與 `Last updated by`。
- `frontend/src/features/contacts/ContactDetailPage.test.tsx`（修改）：補齊測試資料並驗證詳細頁與時間軸歸屬。
- `frontend/src/features/contacts/ContactsPage.test.tsx`（修改）：補齊測試資料的歸屬欄位。
- `frontend/src/features/deals/DealsPage.test.tsx`（修改）：補齊測試資料並驗證 `DealDetailPage` 顯示 `Added by` 與 `Last updated by`。
- `frontend/src/features/deals/DealModal.test.tsx`（修改）：補齊測試資料的歸屬欄位。
- `frontend/src/features/pipeline/PipelinePage.test.tsx`（修改）：補齊測試資料的歸屬欄位。
- `frontend/src/features/dashboard/DashboardPage.test.tsx`（修改）：補齊測試資料的歸屬欄位。

### Part 1.7：端對端登入前置與驗證歸屬 E2E（階段一）

- `e2e/helpers.ts`（修改）：新增 `signInWithTestUser(page, { email, password, displayName? })` 輔助函式。
- `e2e/auth.setup.ts`（新增）：Playwright `setup` 專案，透過登入畫面於測試驗證模式登入並輸出 `storageState` 至暫存檔，使既有 6 份 CRM 端對端測試無須逐一改寫即可於已登入狀態執行。
- `e2e/auth.spec.ts`（新增）：以空白 `storageState` 執行，驗證未登入造訪任一路徑皆顯示登入畫面且無 App Shell、直接呼叫所有受保護 `/api/*` 回傳 `401`、登入後跳轉至原目標頁、範例資料顯示 `Sample data`，以及第一位使用者建立紀錄／活動與第二位使用者修改後 `Added by` 與 `Last updated by` 顯示正確。

### Part 2.1：後端全域搜尋（階段二）

- `backend/crm/search.py`（新增）：實作 `GET /api/search?q=...`（受 `Depends(get_current_user)` 保護），僅比對 `organizations`、`contacts`、`deals` 的 `name` 欄位；使用 `backend/db.py` 的 `case_insensitive_contains` 與 `case_insensitive_sort_key` 確保 SQLite／Postgres 一致與 `%`/`_` 跳脫；空白查詢回傳空陣列；每組依名稱 A–Z（次序 `id` 升冪）最多回傳 5 筆，並回傳規格所需摘要欄位。
- `backend/crm/__init__.py`（修改）：匯出 `EXTRA_ROUTERS = (search_router,)` 供 `backend/main.py` 自動掛載。
- `backend/tests/test_search.py`（新增）：測試未登入 `401`、不分大小寫跨三實體搜尋、僅比對名稱不比對 notes／email／industry、空白查詢、`%`/`_` 字面跳脫、每組上限 5 筆與 A–Z 排序，以及 Unicode 大小寫一致比對。

### Part 2.2：前端全域搜尋元件與 E2E（階段二）

- `frontend/src/features/search/searchApi.ts`（新增）：定義搜尋回應型別與 `searchRecords(q, signal)`，重用 `../../api` 匯出的 `apiRequest` 與 `toQuery`。
- `frontend/src/features/search/GlobalSearch.tsx`（新增）：實作頂部列搜尋輸入框（`Search...`、`aria-label="Search records"`、非空清除按鈕）、防抖與 `AbortController` 過期請求取消、無外框線浮動圓角下拉清單、`Organizations`／`Contacts`／`Deals` 分組（隱藏空群組）、輔助資訊與 `JetBrains Mono` 金額、空狀態 *No matching records*、鍵盤上下鍵與 `Enter` 選取跳轉詳細頁並清空關閉、`Escape` 與外部點擊關閉。
- `frontend/src/features/search/GlobalSearch.css`（新增）：搜尋框與下拉清單版面樣式，僅引用 `theme.css` 色彩 Token。
- `frontend/src/features/search/GlobalSearch.test.tsx`（新增）：涵蓋即時分組渲染、隱藏空群組、防抖與取消過期回應、空狀態、清除按鈕、鍵盤導航與點擊導向詳細頁、`Escape` 與外部點擊關閉（使用假計時器或 `debounceMs={0}` 保持單測遠低於 1 秒）。
- `e2e/search.spec.ts`（新增）：驗證在頂部列輸入不同大小寫片段可找到 organization、contact 與 deal 並跳轉至各自詳細頁、查無紀錄顯示 *No matching records*、鍵盤選取生效，以及各列表頁既有表格搜尋框不受影響。

### Part 3.1：主題系統（`Light`／`Dark`／`System`）與使用者選單（階段三）

- `frontend/index.html`（修改）：更新首次繪製前同步腳本，未儲存或無效時預設為 `system` 並依 `window.matchMedia('(prefers-color-scheme: dark)')` 立即套用解析後的 `data-theme` 與 `colorScheme`（同時涵蓋登入畫面與 App Shell）。
- `frontend/src/theme.ts`（修改）：擴充為 `ThemePreference = 'light' | 'dark' | 'system'` 與 `ResolvedTheme = 'light' | 'dark'`；未儲存或無效時預設 `system`；提供 `ThemeProvider` 與 `useTheme()`，並監聽 `prefers-color-scheme` 變更事件即時同步。
- `frontend/src/main.tsx`（修改）：在根層級以 `ThemeProvider` 包覆 `<App />`，確保無論登入畫面或 App Shell 皆即時跟隨系統主題切換。
- `frontend/src/test/setup.ts`（修改）：在 jsdom 測試環境提供可覆寫的 `window.matchMedia` 預設實作，確保所有元件測試在 `System` 預設下穩定且可獨立模擬淺／深裝置外觀。
- `frontend/src/theme.test.ts`（修改）：測試預設 `system` 跟隨 `matchMedia`、`light`／`dark`／`system` 偏好儲存與還原、OS 外觀即時變更事件，以及 `localStorage` 異常退回 `system`。
- `frontend/src/features/user-menu/UserMenu.tsx`（新增）：使用者縮寫按鈕（顯示 `getUserInitials` 結果，附完整名稱／Email 無障礙標籤）與點擊展開的無外框線浮動圓角選單面板，包含使用者名稱／Email 摘要、`Theme` 三選一軌道控制項（`Light`、`Dark`、`System`）、`Sign out` 按鈕、`Escape` 與外部點擊關閉。
- `frontend/src/features/user-menu/UserMenu.css`（新增）：縮寫按鈕、選單面板與主題三選一控制項樣式，僅引用 `theme.css` 色彩 Token。
- `frontend/src/features/user-menu/UserMenu.test.tsx`（新增）：測試縮寫按鈕與身分摘要、展開／收合（點擊、`Escape`、外部點擊）、切換 `Light`／`Dark`／`System` 更新 DOM 與 `localStorage`，以及點擊 `Sign out` 呼叫登出。
- `e2e/theme.spec.ts`（修改）：改為驗證未儲存偏好時預設為 `System` 並透過 Playwright `emulateMedia({ colorScheme })` 確認登入畫面與已登入頁面皆即時跟隨裝置設定；透過使用者縮寫選單切換 `Dark`、`Light`、`System` 並驗證重新整理不閃爍且記住偏好；同時驗證從使用者選單點擊 `Sign out` 返回登入畫面且保留主題選擇。

### Part S：App Shell 頂部列與主測試整合接線（跨階段單一負責人）

- `frontend/src/components/Layout.tsx`（修改）：階段二於 `+ New deal` 左側掛載 `<GlobalSearch />`；階段三移除獨立 `Dark`／`Light` 切換按鈕，改於 `+ New deal` 右側掛載 `<UserMenu />`。
- `frontend/src/theme.css`（修改）：在較窄筆電視窗寬度下適度隱藏 `.brand-tagline` 以維持單列留白、調整 `.topbar-actions` 間距，並移除不再使用的 `.theme-toggle` 樣式。
- `frontend/src/App.test.tsx`（修改）：階段一驗證未登入顯示 `SignInPage` 與已登入顯示 App Shell；階段二驗證頂部列呈現全域搜尋框；階段三改為驗證使用者縮寫選單與 `Light`／`Dark`／`System` 主題切換。
- `docs/TECH_STACK.md`（修改）：於全部階段完成後同步更新資料庫、驗證與部署現況敘述。
- `docs/STATUS.md`（修改）：於全部階段完成後更新指令、架構與驗證紀錄。

---

## 工作順序（Order of work）

整體嚴格依照 **階段一（登入驗證與資料庫）→ 階段二（全域搜尋）→ 階段三（使用者選單與 `System` 主題）** 推進；每一階段結束時都必須通過 `npm run check`（確保全程可建置、可測試、離線執行且每個單元測試 < 1 秒），再進入下一階段。各階段內具備明確介面契約的部分可由不同代理並行實作。

### 階段一：登入驗證、資料庫、歸屬與部署（Phase 1 — Sign-in & Database）

1. **基礎契約與資料層先行（Part 1.1 與 Part 1.2 可並行）**：
   - **Part 1.1** 建立後端相依套件（`pyproject.toml`／`uv.lock`）、`backend/config.py`、更新 `backend/db.py`（歸屬欄位、Postgres 正規化、SQLite Unicode `LOWER` 與查詢輔助）、建立 Alembic migrations（`0001`、`0002`）與 `backend/seed.py`（`Sample data`），並跑通 `backend/tests/test_migrations_and_db.py`。
   - **Part 1.2** 依公開介面實作 `backend/auth.py`（`AuthenticatedUser`、`get_current_user`、Supabase JWKS／HS256 驗證、顯式 `ACCOUNTABLE_TEST_AUTH=1` 離線測試模式、`/api/auth/config` 與 `/api/auth/test-login`），並跑通 `backend/tests/test_auth.py`。
2. **後端路由、部署與前端並行實作（Part 1.3、Part 1.4、Part 1.5、Part 1.6 可同時並行）**：
   - **Part 1.3** 為五大 CRM 路由加上 `Depends(get_current_user)`、寫入並序列化 `created_by`／`updated_by`、更新 `conftest.py` 與全部既有後端測試。
   - **Part 1.4** 更新 `backend/main.py`（啟動自動執行 migrations、掛載 `auth_router` 與 `EXTRA_ROUTERS`、託管 `frontend/dist` 與 `/api/*` 404 JSON）、新增 `render.yaml`、`package.json` 指令、`scripts/dev-test-auth.mjs`、更新 `scripts/test.mjs`、`playwright.config.ts` 與 `.agents/agents/ui-check.md`，並跑通 `test_spa_serving.py`。
   - **Part 1.5** 安裝 `@supabase/supabase-js`、升級 `frontend/src/api.ts`（匯出 `apiRequest`／`toQuery`、Bearer token、401 回呼與歸屬型別）、實作 `authClient.ts`、`AuthContext.tsx`、`SignInPage.tsx`／`SignInPage.css` 並更新 `App.tsx`，跑通前端 auth 單元測試。
   - **Part 1.6** 更新三個詳細頁（`OrganizationDetailPage`、`ContactDetailPage`、`DealDetailPage`）與 `Timeline.tsx` 顯示歸屬，同步更新受影響的前端單元測試資料與斷言。
3. **階段一接線與驗收（Part S 階段一調整 + Part 1.7）**：
   - **Part S** 更新 `frontend/src/App.test.tsx` 以覆蓋未登入顯示登入畫面與已登入顯示 App Shell。
   - **Part 1.7** 建立 `e2e/helpers.ts` 登入輔助、`e2e/auth.setup.ts` 與 `e2e/auth.spec.ts`。
   - 執行 `npm run check`（包含所有既有 6 份 CRM E2E 與既有 `e2e/theme.spec.ts` 透過 `storageState` 全數通過），並確認本機 `npm run build` + `npm start` 可連線至 Supabase 完成登入與 CRUD 操作（初步驗證成功標準 6）。

### 階段二：全域搜尋（Phase 2 — Search）

1. **後端與前端搜尋並行實作（Part 2.1 與 Part 2.2 可同時並行）**：
   - **Part 2.1** 實作 `backend/crm/search.py`（`GET /api/search`）並在 `backend/crm/__init__.py` 匯出 `EXTRA_ROUTERS = (search_router,)`，跑通 `backend/tests/test_search.py`。
   - **Part 2.2** 實作 `frontend/src/features/search/searchApi.ts`、`GlobalSearch.tsx`、`GlobalSearch.css` 與 `GlobalSearch.test.tsx`，並撰寫 `e2e/search.spec.ts`。
2. **階段二接線與驗收（Part S 階段二調整）**：
   - **Part S** 在 `frontend/src/components/Layout.tsx` 的 `+ New deal` 左側掛載 `<GlobalSearch />`，並於 `frontend/src/App.test.tsx` 補上頂部搜尋框斷言。
   - 執行 `npm run check`，確認搜尋單元測試與 `e2e/search.spec.ts` 通過，且既有列表頁搜尋與所有前階段測試維持綠燈。

### 階段三：使用者選單與 `System` 主題（Phase 3 — User Menu）

1. **主題引擎與使用者選單實作（Part 3.1）**：
   - 更新 `frontend/index.html`、`frontend/src/theme.ts`、`frontend/src/main.tsx`、`frontend/src/test/setup.ts` 與 `frontend/src/theme.test.ts`，將未儲存偏好預設改為 `System` 並即時監聽裝置外觀。
   - 實作 `frontend/src/features/user-menu/UserMenu.tsx`、`UserMenu.css` 與 `UserMenu.test.tsx`，更新 `e2e/theme.spec.ts` 驗證 `System` 預設、裝置切換、選單主題記憶與 `Sign out`。
2. **階段三接線、文件同步與最終驗收（Part S 階段三收尾）**：
   - **Part S** 在 `frontend/src/components/Layout.tsx` 移除舊頂部 `Dark`／`Light` 切換按鈕並於 `+ New deal` 右側接入 `<UserMenu />`，更新 `frontend/src/theme.css`（筆電寬度 `.brand-tagline` 響應式隱藏與頂部列間距）與 `frontend/src/App.test.tsx`，並同步更新 `docs/TECH_STACK.md` 與 `docs/STATUS.md`。
   - 執行完整 `npm run check`（同時確認有無 `.env` 皆通過且絕不連線 Supabase，每個單元測試皆 < 1 秒）。
   - 以 `npm run dev:test-auth` 啟動本機離線測試模式，執行真實瀏覽器視覺與品牌檢驗（涵蓋登入畫面、全域搜尋下拉、使用者縮寫選單、淺／深／系統模式與詳細頁／時間軸歸屬）。
   - 執行 `npm run build` 與 `npm start` 在本機以 Render 單一服務方式啟動，透過真實瀏覽器連線 Supabase 完成登入、搜尋、歸屬檢視、主題切換與登出驗證。

---

## 風險（Risks）

1. **測試流程意外讀取 `.env` 或連線 Supabase**：
   - **風險**：若開發者直接執行 `uv run pytest` 或 `npx playwright test`（而非透過 `npm test`），且本機根目錄存在 `.env`，後端可能讀到正式 `DATABASE_URL` 或 `SUPABASE_URL`。
   - **緩解**：`backend/config.py` 在 `ACCOUNTABLE_IGNORE_DOTENV=1` 或 `ACCOUNTABLE_TEST_AUTH=1` 時完全略過 `.env`；`backend/tests/conftest.py`（於 `pytest_configure` 階段）、`playwright.config.ts` 與 `scripts/test.mjs` 三處同步強制設定上述旗標並清除 `DATABASE_URL`／`SUPABASE_URL`／`SUPABASE_PUBLISHABLE_KEY`。
2. **Supabase JWT 簽章演算法差異（ES256／RS256 JWKS vs 舊版 HS256）**：
   - **風險**：新版 Supabase 專案使用非對稱簽章（JWKS），而部分既有專案可能仍簽發 HS256 token；且 `.env` 僅提供 `SUPABASE_PUBLISHABLE_KEY` 而無 JWT secret。
   - **緩解**：`backend/auth.py` 優先以 `PyJWT[crypto]` + 快取 JWKS 本地驗證 ES256／RS256（低延遲且無每請求外部呼叫）；若遇到 HS256 標頭則退回使用 `SUPABASE_PUBLISHABLE_KEY` 呼叫 `GET {SUPABASE_URL}/auth/v1/user` 驗證，兩種設定皆可運作。
3. **Render 免費方案建置環境、冷啟動與 Supabase Pooler 連線**：
   - **風險**：Render 免費方案的 Python 服務在建置階段需同時具備 `uv` 與 Node／`npm`；服務休眠喚醒後初次連線至 Supabase Pooler 可能遇到閒置連線中斷或 IPv6 路由問題（Supabase Direct Connection 僅支援 IPv6，Pooler 支援 IPv4）。
   - **緩解**：`render.yaml` 的 `buildCommand` 明確確保 `uv` 與前端建置步驟皆可重現；`backend/db.py` 對 Postgres 啟用 `pool_pre_ping=True` 並正規化 `postgresql+psycopg://`；搭配 Supabase Session／Transaction Pooler URL，啟動 migrations 保持輕量冪等以避免超過 Render 健康檢查逾時。
4. **SQLite 與 Postgres 的大小寫比對與萬用字元差異**：
   - **風險**：SQLite 原生 `LIKE` 僅對 ASCII 不分大小寫，對非 ASCII（如重音字元）與 Postgres `ILIKE` 行為不一致；未跳脫 `%` 與 `_` 會讓字面搜尋變成萬用比對。
   - **緩解**：在 `backend/db.py` 集中實作 `case_insensitive_contains`，於 SQLite 註冊 Python Unicode `LOWER` 函式，並統一以 `func.lower(col).like(escaped_lower, escape="\\")` 進行查詢與排序，讓 SQLite 測試與 Postgres 正式環境結果一致。
5. **`gitleaks` 誤報測試用 JWT 與護欄門檻（覆蓋率 >= 80%、圈複雜度 <= 15、`ty`）**：
   - **風險**：在測試檔中寫死 `eyJ...` 格式字串會觸發 `gitleaks` 的 JWT 規則失敗；Alembic 自動產生的大量樣板程式碼若未精簡會拉低 `pytest --cov` 覆蓋率或觸發 `ty`／`ruff` 警告；`GlobalSearch.tsx` 與 `UserMenu.tsx` 的鍵盤／狀態邏輯若集中在單一函式易超過 ESLint 圈複雜度上限 15。
   - **緩解**：所有測試 token 皆於測試執行期間動態簽發，絕不把任何 JWT 字串寫進 git；精簡 `backend/migrations/env.py` 並補齊型別標註與單元測試；將 `GlobalSearch` 與 `UserMenu` 拆分為職責單一的小型子元件與純函式。
6. **單一單元測試逾時（超過 1 秒門檻）**：
   - **風險**：若每個後端測試重複建立重型連線或進行真實網路等待，或前端防抖測試使用真實 250–300ms `setTimeout`，單測容易接近或超過 1 秒並在慢速 CI 逾時。
   - **緩解**：Alembic 直接重用測試 `Connection`、非對稱金鑰對以模組級 fixture 快取一次產生、前端搜尋元件接受可注入的 `debounceMs`（或以 `vi.useFakeTimers()` 測試），並以 `pytest --durations=0` 與 Vitest 逐項計時驗證每一項單測皆低於 1 秒。
7. **頂部列在筆電寬度下的水平空間壓力**：
   - **風險**：頂部列同時容納品牌識別、5 個導覽頁籤、搜尋框、`+ New deal` 與使用者縮寫按鈕，在 1280px 視窗下若未預留空間易折行或擠壓。
   - **緩解**：移除獨立 `Dark`／`Light` 按鈕騰出空間，並在 `theme.css` 於窄筆電寬度適度隱藏 `.brand-tagline`，確保 1280px–1440px 皆維持寬裕單列且無外框線。

---

## 驗證與測試（Proof）

### 後端單元測試（`pytest`，全離線且每項 < 1 秒，覆蓋率 >= 80%）

- **`backend/tests/test_migrations_and_db.py`**（新增）：
  - 全新 SQLite 資料庫執行 `run_migrations` 建立全部四張表與 `created_by`／`updated_by` 欄位，且重複執行具冪等性。
  - 從 `0001_initial_schema` 升級至 `0002_add_attribution_columns` 可安全補齊歸屬欄位並保留既有資料（預設值 `Sample data`）。
  - `postgres://` 與 `postgresql://` 連線字串正確正規化為 `postgresql+psycopg://`；`ACCOUNTABLE_DB_PATH` 優先於 `DATABASE_URL`。
  - 測試模式（`ACCOUNTABLE_IGNORE_DOTENV=1`）下即使存在 `.env` 也不會載入其中設定。
  - `case_insensitive_contains` 對 ASCII、Unicode 大小寫以及 `%`、`_`、`\` 字面字元皆回傳精確結果。
- **`backend/tests/test_auth.py`**（新增）：
  - `GET /api/health` 與 `GET /api/auth/config` 不需驗證即可回應；所有受保護路由（`/api/dashboard`、`/api/organizations`、`/api/contacts`、`/api/deals`、`/api/activities`）在無標頭、格式錯誤、簽章錯誤或過期 token 時皆回傳 `401`。
  - 使用本地臨時 ES256／RS256 金鑰對模擬 JWKS 驗簽，驗證有效 token 成功解析使用者，並驗證錯誤 `iss`／`aud`／`exp` 遭拒。
  - 模擬 HS256 token 退回 `/auth/v1/user` 驗證（純 mock，無真實網路請求）。
  - 驗證顯示名稱解析順序：`user_metadata.display_name` → `full_name` → `name` → `email`（空白字串自動跳過）。
  - 驗證未設定 `ACCOUNTABLE_TEST_AUTH=1` 時，`GET /api/auth/config` 回傳 `mode: "supabase"` 且 `POST /api/auth/test-login` 回傳 `404`（絕不自動降級）。
- **`backend/tests/test_spa_serving.py`**（新增）：
  - 當暫存 `dist` 目錄存在時，`GET /` 與深層前端路由（如 `/deals/12`）回傳 `index.html`，靜態資源回傳對應檔案，未知 `/api/does-not-exist` 回傳 `404` JSON。
- **`backend/tests/test_seed_and_health.py`**、**`test_organizations.py`**、**`test_contacts.py`**、**`test_deals_and_pipeline.py`**、**`test_activities.py`**、**`test_dashboard.py`**（更新）：
  - 既有全部商業邏輯、驗證與數學計算測試在驗證架構下持續通過。
  - 範例資料的所有 organizations、contacts、deals 與 activities 皆具有 `created_by == "Sample data"` 與 `updated_by == "Sample data"`。
  - 使用者 A 建立紀錄時 `created_by` 與 `updated_by` 皆為 A；使用者 B 修改（含 `PUT`、`PATCH /api/deals/{id}/move` 與跟進勾選）後 `created_by` 維持 A、`updated_by` 更新為 B；自動 `stage_change` 活動的 `created_by` 與 `updated_by` 皆為執行移動的使用者。
  - 請求主體夾帶 `created_by`／`updated_by` 一律忽略；刪除 organization 或 contact 所造成的被動解除關聯不覆寫關聯紀錄的 `updated_by`。
- **`backend/tests/test_search.py`**（新增，階段二）：
  - 未登入呼叫 `GET /api/search?q=a` 回傳 `401`。
  - 跨 `organizations`、`contacts`、`deals` 以名稱片段不分大小寫（含大小寫混合與 Unicode）皆可命中；僅比對 `name` 不比對 `notes`、`email`、`industry`。
  - 空白或僅空白查詢回傳三組空陣列；查詢 `%` 與 `_` 僅作字面比對不回傳全表。
  - 每組結果皆依名稱不分大小寫 A–Z（同名稱依 `id` 升冪）排序且最多回傳 5 筆。

### 前端單元測試（`vitest`，全離線且每項 < 1 秒，覆蓋率 >= 80%）

- **`frontend/src/api.test.ts`**（更新）：
  - 自動附帶 `Authorization: Bearer <token>` 標頭；回應 `401` 時觸發未授權回呼並丟出錯誤；正確呼叫 `api.auth.config()` 與 `api.auth.testLogin()`。
- **`frontend/src/features/auth/authClient.test.ts`**（新增）：
  - 驗證四層顯示名稱退回與 `getUserInitials`（多字 `Alex Chen` → `AC`、單字 `Maya` → `MA`、Email `alex.chen@example.com` → `AC` 與 `alex@example.com` → `AL`）。
  - 驗證測試模式登入、還原 session 與登出，以及 Supabase 模式委派至注入的模擬用戶端且不觸發網路呼叫。
- **`frontend/src/features/auth/SignInPage.test.tsx`**（新增）：
  - 渲染 `Email`、`Password` 與 `Sign in`；提交中顯示 `Signing in...` 並停用按鈕；驗證失敗顯示行內錯誤並保留已輸入 Email；確認不存在註冊、Google 登入、Magic Link 或重設密碼元素。
- **`frontend/src/features/organizations/OrganizationsPage.test.tsx`**、**`ContactDetailPage.test.tsx`**、**`DealsPage.test.tsx`**、**`Timeline.test.tsx`**（更新）與其餘既有頁面測試（`ContactsPage.test.tsx`、`DealModal.test.tsx`、`PipelinePage.test.tsx`、`DashboardPage.test.tsx`）：
  - 詳細頁呈現 `Added by` 與 `Last updated by`，時間軸每筆項目呈現 `created_by`（含 `Sample data` 與團隊成員姓名），而列表表格與 Pipeline 卡片維持精簡不顯示歸屬欄位。
- **`frontend/src/features/search/GlobalSearch.test.tsx`**（新增，階段二）：
  - 輸入後呼叫 `searchRecords` 並依 `Organizations`、`Contacts`、`Deals` 分組顯示、隱藏空群組；查無結果顯示 *No matching records*。
  - 防抖合併快速輸入並以 `AbortController` 取消過期請求，避免舊回應蓋過新結果。
  - 支援鍵盤上下鍵選擇與 `Enter` 導向對應詳細頁、點擊結果跳轉並清空搜尋框、清除按鈕清空輸入、`Escape` 與外部點擊關閉下拉清單。
- **`frontend/src/theme.test.ts`**（更新，階段三）：
  - 未儲存、無效值或 `localStorage` 異常時預設為 `system`，並依 `matchMedia('(prefers-color-scheme: dark)')` 解析為 `light` 或 `dark`。
  - 切換並記住 `light`、`dark`、`system`；於 `system` 模式下派發 `matchMedia` `change` 事件可即時更新 `document.documentElement.dataset.theme` 與 `colorScheme`。
- **`frontend/src/features/user-menu/UserMenu.test.tsx`**（新增，階段三）：
  - 顯示正確的 1–2 碼姓名縮寫與無障礙標籤；點擊開啟選單顯示完整名稱與 Email；切換 `Light`／`Dark`／`System` 同步更新主題與 `localStorage`；點擊 `Sign out` 呼叫登出；按 `Escape` 與點擊外部區域關閉選單。
- **`frontend/src/App.test.tsx`**（更新）：
  - 未登入時所有路由顯示登入畫面且不顯示導覽列；登入後顯示 App Shell、全域搜尋框、使用者縮寫選單與 `+ New deal`（不再顯示舊頂部 `Dark`／`Light` 按鈕）。

### 端對端測試（Playwright E2E，全離線且零 Console／Page 錯誤）

- **`e2e/auth.setup.ts`**（新增）：在測試驗證模式下透過登入畫面登入並產生暫存 `storageState`，供已登入測試專案重用。
- **`e2e/auth.spec.ts`**（新增，階段一，以未登入空白狀態執行）：
  - 未登入造訪 `/`、`/organizations`、`/contacts`、`/deals`、`/pipeline` 與 `/deals/1` 皆顯示登入畫面且不渲染導覽列。
  - 未帶 token 請求 `/api/dashboard`、`/api/organizations`、`/api/contacts`、`/api/deals`、`/api/activities`（以及階段二後的 `/api/search`）皆回傳 `401`。
  - 在登入畫面以測試帳號登入後自動進入原先請求頁面；確認預先載入紀錄與活動顯示 `Sample data`。
  - 以使用者 A 新增 organization、contact、deal 與手動 activity 並推進交易階段產生 `stage_change`；確認詳細頁與時間軸顯示使用者 A；再以使用者 B 登入編輯紀錄，確認 `Added by` 維持使用者 A、`Last updated by` 更新為使用者 B。
- **`e2e/search.spec.ts`**（新增，階段二）：
  - 於頂部搜尋框分別輸入小寫、大寫與混合大小寫片段，命中對應的 organization、contact 與 deal，點選或以鍵盤導航直達詳細頁並自動清空關閉下拉清單。
  - 輸入無相符字串顯示 *No matching records*；按 `Escape` 關閉下拉清單。
  - 前往 `Organizations`、`Contacts`、`Deals` 確認各列表頁既有表格搜尋框仍正常運作。
- **`e2e/theme.spec.ts`**（更新，階段三）：
  - 未儲存 `accountable-theme` 時預設為 `System`：透過 `page.emulateMedia({ colorScheme: 'dark' })` 與 `'light'` 驗證登入畫面與已登入畫面皆即時跟隨系統外觀。
  - 點擊頂部使用者縮寫開啟選單，切換 `Dark`、`Light`、`System`，確認表面色與對比符合品牌規範且重新整理不閃爍錯誤模式。
  - 點擊選單內 `Sign out` 確認結束 session 回到登入畫面，且重新載入後先前選擇的主題偏好仍被記住。
- **既有 6 份 CRM 回歸測試**（`e2e/dashboard.spec.ts`、`e2e/organizations.spec.ts`、`e2e/contacts.spec.ts`、`e2e/deals.spec.ts`、`e2e/pipeline.spec.ts`、`e2e/activities-and-persistence.spec.ts`）：
  - 透過 `storageState` 於已登入狀態下全數通過，驗證所有既有 CRM 操作與持久化完全正常。

### 護欄指令與最終實機驗收

1. **自動化護欄與離線隔離（成功標準 1、2、3、4、5）**：
   - 在本機有 `.env` 與暫時無 `.env`（或空設定環境）下皆執行 `npm run check`，確認 `gitleaks`、`ruff`、`ty`、`prettier`、`eslint`、`tsc`、`pytest --cov`（>= 80%）、`vitest --coverage`（>= 80%）與 Playwright E2E 全數通過且絕不連線 Supabase。
   - 執行 `uv run pytest --durations=0` 與 `npm --workspace frontend run test -- --reporter=verbose`，確認每一項單元測試皆於 **1 秒以內** 完成。
2. **真實瀏覽器視覺與品牌走查**：
   - 以 `npm run dev:test-auth` 啟動離線測試版應用，在真實瀏覽器檢查登入畫面、頂部搜尋下拉清單、使用者縮寫選單（`Light`／`Dark`／`System`）與詳細頁／時間軸歸屬，確認淺／深色模式皆符合 [品牌指南](../../../.agents/skills/brand/SKILL.md)（無外框線或單側邊框、無漸層、對比清晰、字體與簡明英文文案正確）。
3. **本機 Render 等效實機驗證（成功標準 6）**：
   - 執行 `npm run build` 後以 `npm start` 啟動單一 FastAPI 行程（讀取本機 `.env` 中的 Supabase 設定），確認啟動時自動套用 migrations 並載入 `Sample data`，於瀏覽器透過真實 Supabase Auth 帳號完成登入、全域搜尋、建立與編輯紀錄檢視歸屬、切換主題與登出。
