# 架構、指令與共用規則

本文件屬於 [Accountable 產品規格書](../spec.md) 的一部分。

## 架構與指令

依據 [TECH_STACK.md](../TECH_STACK.md)：

- **前端（`frontend/`）**：TypeScript、React 19 與 Vite，設定為 npm workspace。使用函式庫包含 `react-router-dom`（路由）、`@tanstack/react-table`（資料表格）、`recharts`（圖表）、`@dnd-kit/core` 與 `@dnd-kit/sortable`（拖曳排序）、`lucide-react`（圖示），以及 `@fontsource/*`（字體隨應用程式打包，不從網際網路載入任何資源）。
- **後端（`backend/`）**：Python 3.12（於專案根目錄以 `uv`、`pyproject.toml` 與 `uv.lock` 管理）、FastAPI，以及 SQLAlchemy Core（不使用原始 SQL）。
  - `backend/main.py` 負責建立應用程式（`create_app`）、註冊路由，並允許本機前端來源（`127.0.0.1`／`localhost` 的 `5173` 與 `4173` 埠）。
  - `backend/db.py` 定義資料表與資料庫引擎。資料庫選用順序為：`ACCOUNTABLE_DB_PATH`（檔案路徑），其次為 `DATABASE_URL`，最後預設為 `backend/accountable.db`。
  - `backend/seed.py` 存放範例資料。
  - `backend/crm/` 每個領域對應一個模組：`organizations`、`contacts`、`deals`、`activities` 與 `dashboard`，各自負責驗證、查詢與 `/api` 路由。
- **啟動流程**：後端啟動時會建立任何缺少的資料表；若資料庫為空，則自動填入範例資料。
- **指令**（定義於專案根目錄的 npm scripts，在 Mac、Linux 與 Windows 上行為一致）：
  - `npm run dev`：同時啟動後端（`http://127.0.0.1:8000`）與前端（`http://127.0.0.1:5173`）。
  - `npm run seed`：在單一交易（transaction）中清空資料庫並還原範例資料。
  - `npm test`：執行後端單元測試（`pytest`）、前端單元測試（`vitest`）與端對端測試（Playwright），任一測試套件失敗即回傳非零結束碼。
- **測試**：
  - `backend/tests/`：使用 `pytest` 針對隔離的暫存 SQLite 資料庫執行。
  - `frontend/src/**/*.test.ts(x)`：使用 `vitest` 搭配 React Testing Library 執行。
  - `e2e/`：使用 `@playwright/test` 搭配本機已安裝的 Google Chrome（未安裝 Chrome 時退回 Microsoft Edge）。會使用專屬資料庫自行啟動後端與前端，因此執行測試絕不會改動使用者的資料。

## 共用資料模型慣例

所有資料表皆以 SQLAlchemy Core 定義於 `backend/db.py`。時間戳一律以 UTC 儲存。金額以美元浮點數儲存，顯示時加上 `$` 並使用 `JetBrains Mono` 字體。

## 共用商業規則

- **刪除前先確認**：刪除前一律跳出確認對話框，並說明會對關聯紀錄造成何種影響（各實體的刪除規則詳見對應領域規格檔）。
- **驗證規則**：名稱不得為空白；公司網站必須為具主機名稱的 `http://` 或 `https://` URL（前端也只將此類安全 URL 渲染為超連結）；交易金額不得為負數；成交機率須為 `0` 到 `100` 的整數且表單中不可留空；連結到不存在的 organization、contact 或 deal 時回傳 `404`。
- **範例資料**（啟動時若資料庫為空會自動填入，亦可由 `npm run seed` 還原）：
  - 6 筆 organizations，涵蓋 Logistics、Manufacturing、Healthcare、Retail、Clean Energy 與 Field Services。
  - 12 筆 contacts：4 筆 `lead`、4 筆 `qualified`、4 筆 `customer`。
  - 18 筆 deals，涵蓋所有階段（3 筆 `New`、3 筆 `Qualified`、3 筆 `Proposal`、2 筆 `Negotiation`、5 筆 `Won`、2 筆 `Lost`），包含過去幾個月已成交與流失的交易、預計未來幾個月結案的交易，以及數筆已逾期的交易。
  - 22 筆 activities（含 notes、calls、emails 與 stage changes），且包含已逾期（overdue）與即將到期（due soon）的 follow-ups。
  - 所有日期皆相對於執行 seed 當天動態計算，確保畫面始終維持在最新時間感。

## 共用 API 慣例（`/api`）

所有端點皆接收與回傳 JSON。驗證錯誤回傳 `422`；查無紀錄回傳 `404`。列表端點接受 `search`、`sort_by` 與 `sort_dir`（`asc`／`desc`）查詢參數。

- **健康檢查（Health）**：`GET /api/health` → `{ "status": "ok" }`
