# 架構、指令與共用規則

本文件屬於 [Accountable 產品規格書](../spec.md) 的一部分。關於驗證與紀錄歸屬請見 [登入驗證、使用者與紀錄歸屬](auth.md)，關於全域搜尋請見 [全域搜尋](search.md)。

## 架構與指令

依據 [TECH_STACK.md](../TECH_STACK.md)：

- **前端（`frontend/`）**：TypeScript、React 19 與 Vite，設定為 npm workspace。使用函式庫包含 `react-router-dom`（路由）、`@tanstack/react-table`（資料表格）、`recharts`（圖表）、`@dnd-kit/core` 與 `@dnd-kit/sortable`（拖曳排序）、`lucide-react`（圖示），以及 `@fontsource/*`（字體隨應用程式本地打包，不從外部 CDN 載入）。前端僅持有公開的 `SUPABASE_URL` 與 `SUPABASE_PUBLISHABLE_KEY`（透過 `GET /api/auth/config` 取得），並於每次呼叫受保護 API 時帶入 `Authorization: Bearer <token>`。
- **後端（`backend/`）**：Python 3.12（於專案根目錄以 `uv`、`pyproject.toml` 與 `uv.lock` 管理）、FastAPI，以及 SQLAlchemy Core（不使用原始 SQL）。
  - `backend/main.py` 負責建立應用程式（`create_app`）、於 lifespan 執行資料庫 migrations 與初次範例資料載入、註冊所有 `/api` 路由（`auth`、`search`、`dashboard`、`organizations`、`contacts`、`deals`、`activities`），允許本機開發前端來源（`127.0.0.1`／`localhost` 的 `5173` 與 `4173` 埠），並在建置好的前端靜態檔（`frontend/dist`）存在時由 FastAPI 直接提供靜態資源與 SPA 退回路由（非 `/api` 路徑皆回傳 `index.html`；未匹配的 `/api/*` 路徑一律回傳 `404` JSON，絕不回傳 `index.html`）。
  - `backend/db.py` 定義資料表與資料庫引擎，同時相容 Postgres（Supabase 正式與開發環境）與 SQLite（測試環境）。資料庫選用順序為：`ACCOUNTABLE_DB_PATH`（測試專用獨立 SQLite 路徑），其次為 `DATABASE_URL`（於非測試模式由環境變數或 `.env` 載入，指向 Supabase Postgres），最後才退回預設本機 SQLite（`backend/accountable.db`）。
  - **資料庫 Migrations**：結構變更以版本化 migrations 管理並納入 git；後端啟動時會自動執行尚未套用的 migrations，且同一組 migrations 同時支援 Postgres 與 SQLite。在 PostgreSQL 上，migrations 會對 `public` schema 的所有資料表（`alembic_version`、`organizations`、`contacts`、`deals`、`activities`）啟用 Row-Level Security（RLS）且不開放 `anon`／`authenticated` policy，以封鎖 Supabase PostgREST 直接讀寫，同時維持 FastAPI 透過 `DATABASE_URL` 的正常存取。
  - `backend/seed.py` 存放範例資料（所有預先載入紀錄皆標示 `Sample data`）。
  - `backend/crm/` 各領域模組（`organizations`、`contacts`、`deals`、`activities`、`dashboard`、`search`）與驗證模組（`auth`），各自負責驗證、查詢與 `/api` 路由。
- **環境設定（`.env`）**：
  - 專案根目錄的 `.env`（由 git 忽略，絕不提交）存放 `DATABASE_URL`、`SUPABASE_URL` 與 `SUPABASE_PUBLISHABLE_KEY`。
  - 正式執行與本機連結 Supabase 開發時需要網際網路連線；測試流程一律忽略 `.env` 中的 Supabase 與 Postgres 設定。
- **部署（Render 免費方案與 `render.yaml`）**：
  - 以專案根目錄的 `render.yaml` 描述單一 Render Web Service：建置階段安裝後端相依套件並建置前端（`frontend/dist`）；啟動階段由 FastAPI（`uvicorn` 綁定 `0.0.0.0:$PORT`）自動執行資料庫 migrations、在資料庫為空時載入範例資料，並同時提供建置好的前端與 `/api` 服務，對外透過其 `onrender.com` 網址回應，並以 `/api/health` 作為健康檢查端點。
  - `DATABASE_URL`、`SUPABASE_URL` 與 `SUPABASE_PUBLISHABLE_KEY` 在 `render.yaml` 中標示為手動於 Render 後台填入（`sync: false`），絕不將實際值寫入任何受版控檔案。
- **啟動流程**：後端啟動時先執行資料庫 migrations；若四張核心資料表皆為空，則自動填入範例資料。
- **指令**（定義於專案根目錄的 npm scripts，在 Mac、Linux 與 Windows 上行為一致）：
  - `npm run dev`：同時啟動後端（`http://127.0.0.1:8000`）與前端開發伺服器（`http://127.0.0.1:5173`），使用 `.env` 中的 Supabase 設定。
  - `npm run build` 與 `npm start`（本機模擬 Render 單一服務啟動方式）：先建置 `frontend/dist`，再以單一 FastAPI 行程同時提供建置好的前端與 API，並連線至 `.env` 中的 Supabase 完成登入與操作。
  - `npm run seed`：在單一交易（transaction）中清空資料庫並還原範例資料。
  - `npm test`：執行後端單元測試（`pytest`）、前端單元測試（`vitest`）與端對端測試（Playwright），任一測試套件失敗即回傳非零結束碼。
  - `npm run check`／`npm run check:quick`：執行機密掃描、格式、Lint（圈複雜度 <= 15）、型別檢查與測試套件（覆蓋率 >= 80%）。
- **測試與效能要求**：
  - 無論 `.env` 是否存在或是否填有 Supabase 設定，`npm run check` 與 `npm test` 皆完全離線執行、絕不連線至 Supabase，且 CI 不需要任何機密設定。
  - **單元測試速度**：每一項單元測試（`backend/tests/` 與 `frontend/src/**/*.test.ts(x)`，含既有與新增）在本機上皆須於 **1 秒以內** 完成，以確保較慢的 CI 環境仍能穩定快速執行。
  - `backend/tests/`：使用 `pytest` 針對隔離的暫存 SQLite 資料庫與離線測試驗證模式執行。
  - `frontend/src/**/*.test.ts(x)`：使用 `vitest` 搭配 React Testing Library 執行。
  - `e2e/`：使用 `@playwright/test` 搭配本機已安裝的 Google Chrome（未安裝 Chrome 時退回 Microsoft Edge）。以隔離的暫存 SQLite 資料庫與離線測試驗證模式自行啟動後端與前端，絕不接觸 Supabase 或改動正式資料。

## 共用資料模型慣例

所有資料表皆以 SQLAlchemy Core 定義於 `backend/db.py` 並由版本化 migrations 建立與演進。時間戳一律以 UTC 儲存。金額以美元浮點數儲存，顯示時加上 `$` 並使用 `JetBrains Mono` 字體。四張核心資料表（`organizations`、`contacts`、`deals`、`activities`）皆包含 `created_by` 與 `updated_by`（`String(255)`，Not null）記錄新增者與最後修改者（規則詳見 [登入驗證、使用者與紀錄歸屬](auth.md)）。

## 共用商業規則

- **刪除前先確認**：刪除前一律跳出確認對話框，並說明會對關聯紀錄造成何種影響（各實體的刪除規則詳見對應領域規格檔）。
- **驗證規則**：名稱不得為空白；公司網站必須為具主機名稱的 `http://` 或 `https://` URL（前端也只將此類安全 URL 渲染為超連結）；交易金額不得為負數；成交機率須為 `0` 到 `100` 的整數且表單中不可留空；連結到不存在的 organization、contact 或 deal 時回傳 `404`。
- **不分大小寫搜尋一致性**：所有搜尋查詢（包含頂部列全域搜尋與各列表 API 的 `search` 參數）皆不分大小寫，在 SQLite 與 Postgres 上維持一致行為。
- **範例資料**（啟動時若資料庫為空會自動填入，亦可由 `npm run seed` 還原；所有紀錄的 `created_by` 與 `updated_by` 皆為 `Sample data`）：
  - 6 筆 organizations，涵蓋 Logistics、Manufacturing、Healthcare、Retail、Clean Energy 與 Field Services。
  - 12 筆 contacts：4 筆 `lead`、4 筆 `qualified`、4 筆 `customer`。
  - 18 筆 deals，涵蓋所有階段（3 筆 `New`、3 筆 `Qualified`、3 筆 `Proposal`、2 筆 `Negotiation`、5 筆 `Won`、2 筆 `Lost`），包含過去幾個月已成交與流失的交易、預計未來幾個月結案的交易，以及數筆已逾期的交易。
  - 22 筆 activities（含 notes、calls、emails 與 stage changes），且包含已逾期（overdue）與即將到期（due soon）的 follow-ups。
  - 所有日期皆相對於執行 seed 當天動態計算，確保畫面始終維持在最新時間感。

## 共用 API 慣例（`/api`）

所有端點皆接收與回傳 JSON。除公開啟動端點（`GET /api/health`、`GET /api/auth/config`）外，所有 `/api/*` 路由皆須附帶有效的 `Authorization: Bearer <token>` 標頭，未登入或 token 無效時回傳 `401`。驗證錯誤回傳 `422`；查無紀錄回傳 `404`。列表端點接受 `search`、`sort_by` 與 `sort_dir`（`asc`／`desc`）查詢參數。

- **健康檢查（Health）**：`GET /api/health` → `{ "status": "ok" }`（公開端點）。
- **驗證設定（Auth config）**：`GET /api/auth/config`（公開端點，詳見 [登入驗證、使用者與紀錄歸屬](auth.md)）。
