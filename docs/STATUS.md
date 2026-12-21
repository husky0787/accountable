# Accountable — 專案狀態

**Accountable Sales CRM**（MVP、品質護欄、淺色／深色／系統主題、多使用者 Supabase Auth 登入、紀錄歸屬、全域搜尋、使用者選單與 Render 單一服務部署設定）已完成實作，並通過後端單元測試、前端單元測試、Playwright 端對端測試與建置驗證。

## 執行、重設資料與測試方式

所有指令皆從專案根目錄執行（在 Mac、Linux 與 Windows 上皆適用）：

- **啟動應用程式（同時啟動後端與前端）**：

  ```bash
  npm run dev
  ```

  前端開於 `http://127.0.0.1:5173`，FastAPI 後端開於 `http://127.0.0.1:8000`（讀取本機 `.env` 中的 Supabase Postgres 與 Auth 設定；首次啟動自動執行 Alembic migrations 並在資料庫為空時載入標示為 `Sample data` 的範例資料）。

- **離線測試模式啟動（供 `ui-check` 或離線開發使用，不接觸 Supabase）**：

  ```bash
  npm run dev:test-auth
  ```

- **本機模擬 Render 單一服務建置與啟動**：

  ```bash
  npm run build
  npm start
  ```

  先建置 `frontend/dist`，再由單一 FastAPI 行程於 `http://127.0.0.1:8000` 同時提供靜態前端與 `/api` 服務。

- **重設資料庫為範例資料**：

  ```bash
  npm run seed
  ```

  清空所有資料表並還原初始範例資料（6 筆 organizations、12 筆 contacts、18 筆涵蓋 6 個階段的 deals，以及 22 筆含即將到期與逾期跟進事項的 activities）。

- **執行全部測試（hooks `node:test` + 後端 `pytest` + 前端 `vitest` + Playwright E2E，單元測試覆蓋率 >= 80%）**：

  ```bash
  npm test
  ```

  使用隔離的暫存 SQLite 資料庫與離線測試驗證模式（`ACCOUNTABLE_TEST_AUTH=1`、`ACCOUNTABLE_IGNORE_DOTENV=1`），無論 `.env` 是否存在皆絕不連線至 Supabase，並會自動啟動測試用的前後端伺服器。

- **執行完整護欄檢查（gitleaks、格式、Lint 與複雜度 <= 15、型別檢查與 `npm test`）**：

  ```bash
  npm run check
  ```

  使用 `npm run check:quick` 可執行除 Playwright E2E 以外的所有檢查；使用 `npm run format` 可自動格式化後端（`ruff format`）與前端（`prettier`）檔案。

## 已完成項目

- **規格與設計**：[spec.md](spec.md)、MVP 的 [intent.md](changes/mvp/intent.md) 與 [plan.md](changes/mvp/plan.md)，以及位於 `docs/mockups/` 的核定 **Editorial Calm** 視覺稿（[mockup-4-editorial-funnel.html](mockups/mockup-4-editorial-funnel.html)）。
- **後端（`backend/`）**：FastAPI + SQLAlchemy Core（零原始 SQL）搭配本機 SQLite（`backend/db.py`、`backend/seed.py`、`backend/main.py`），以及 `backend/crm/` 下的各領域模組（`organizations`、`contacts`、`deals`、`activities`、`dashboard`）。
- **前端（`frontend/`）**：React + TypeScript + Vite 搭配離線打包字體（`Instrument Sans`、`Instrument Serif`、`JetBrains Mono`）、Editorial Calm 淺色主題（`frontend/src/theme.css`）、共用元件（`Layout`、`DataTable`、`Modal`、`Badges`、`Timeline`）與功能模組（含漸縮 SVG Sales Funnel 與 Recharts 折線／長條圖的 `dashboard`、`organizations`、`contacts`、`deals`，以及 `@dnd-kit` 六欄式 `pipeline`）。
- **程式碼審查與強化（`docs/REVIEW.md`）**：
  - 依錯誤、安全性與規格／計畫一致性將 `mvp` 與 `main`／`origin/main` 進行審查，並修復全部 10 項 Important 問題與 4 項功能性 Nits：
    - **測試隔離與工具鏈**：在 `backend/db.py` 讓 `ACCOUNTABLE_DB_PATH` 優先於 `DATABASE_URL`、在 `scripts/test.mjs` 與 `playwright.config.ts` 清除 `DATABASE_URL`、在 `backend/main.py` 將資料庫引擎建立延遲至 FastAPI lifespan、使 `reset_and_seed` 在單一交易內原子執行，並在 `playwright.config.ts` 加入 macOS／Linux 瀏覽器退回機制。
    - **安全性與驗證**：強制檢驗 Organization `website` 為 `http://`／`https://` URL（後端驗證與前端 `isSafeHttpUrl`）、限制 `POST`/`PUT /api/activities` 僅接受手動類型（`note`、`call`、`email`）且須關聯 `contact_id` 或 `deal_id`、禁止編輯自動 `stage_change` 紀錄，並將帶時區的 `occurred_at` 標準化為 UTC。
    - **UX、指標與規格對齊**：為所有刪除／快速更新／時間軸操作補上行內錯誤處理，以及不破壞畫面狀態的 Dashboard 錯誤橫幅；將未來結案日交易標記為 `Won`／`Lost` 時自動把 `close_date` 改為今天，並對齊 `Deals won` KPI 副標（`All won`）；全域 `+ New deal` 儲存後同步以 `refreshKey` 刷新 Organizations 與詳細頁；在 `DealModal` 驗證空白 Probability；在 `DealDetailPage` 新增行內快速金額與機率編輯表單；在 Contact／Deal 刪除對話框顯示精確的刪除與解除關聯活動筆數；將 `notes` 納入 Organizations 表格搜尋；並支援將卡片拖放到已滿 Pipeline 欄位的最後一張卡片之後。
- **驗證紀錄（MVP）**：
  - `backend/tests/`：6 組 `pytest` 套件（12 項測試通過）。
  - `frontend/src/`：8 個 `vitest` 測試檔（14 項測試通過）。
  - `e2e/`：6 個 Playwright E2E 測試檔（6 項測試通過，零 console／page 錯誤）。
  - 完成真實瀏覽器走查與 Playwright 視覺比對（對照 [mockup-4-editorial-funnel.html](mockups/mockup-4-editorial-funnel.html)），使 Dashboard（KPI 色塊、漸縮漏斗導引線、右上角圖例、精簡橫向 Recent Activity）與 Pipeline（`#E7EEF0` 欄位、實心彩色階段膠囊、白色卡片、頁首摘要標籤、精簡逾期日期）與核定設計稿一致。
- **為後續變更重組文件（`harness` 分支）**：僅調整文件，未修改程式碼。
  - 將 MVP 的 `intent.md` 與 `plan.md` 移入 [docs/changes/mvp/](changes/mvp/)（修正計畫檔內的相對連結）。
  - 將 `docs/SPEC.md` 更名為 [docs/spec.md](spec.md) 並重寫為現行全產品規格，納入意圖中的問題敘述且不再指向意圖作為權威依據，完整記錄結案日規則、活動驗證、跟進即將到期狀態、刪除筆數與精確範例資料。
  - 更新 [AGENTS.md](../AGENTS.md)：先讀 `docs/spec.md`；每個變更位於 `docs/changes/<branch name>/` 且只讀當前分支資料夾。
  - 更新 [REVIEW.md](REVIEW.md)：新增檢查規則，標出未被規格描述的程式碼。
- **強制檢查與品質護欄（`harness` 分支）**：
  - 新增 `npm run check`、`npm run check:quick` 與 `npm run format`（`scripts/check.mjs`、`scripts/format.mjs`、`scripts/runner.mjs`），強制執行：
    - 透過 `gitleaks` 掃描 git 歷史與工作區機密（`.gitleaks.toml` 允許被 git 忽略的 `.env`，但若 `.env` 被追蹤或曾提交則失敗）。
    - 後端 `ruff format`、`ruff check`（含 `C901` 最大複雜度 15）與 `ty check`。
    - 前端 `prettier`、`eslint`（含推薦 JS、TypeScript、React Hooks、`jsx-a11y` 與最大複雜度 15）與 `tsc -b`。
    - `pytest --cov`（12 項測試、約 90% 覆蓋率）與 `vitest run --coverage`（14 組套件／30 項測試、statements／branches／functions／lines 皆 >= 80%），加上 Playwright E2E 測試（`npm test`）。
- **回饋 Hooks（`harness` 分支）**：
  - 加入 `lefthook` pre-commit hook（[lefthook.yml](../lefthook.yml)，於 `npm install`／`prepare` 自動安裝），對已暫存的前後端檔案執行格式化與 `eslint`、`ruff check`、`tsc`、`ty check` 以及暫存區 `gitleaks`（不執行測試）。
  - 於 [.agents/hooks.json](../.agents/hooks.json) 加入 Antigravity 代理 hooks（實作於 [scripts/agent-hooks.mjs](../scripts/agent-hooks.mjs)）：`PreToolUse`（`scripts/agent-guard-env.mjs`）阻擋任何針對 `.env` 的編輯與終端指令；`Stop`（`scripts/agent-check-on-stop.mjs`）於回合結束時執行 `npm run check:quick`，失敗時每回合最多阻擋一次。
- **CI 工作流程（`harness` 分支）**：
  - 新增 [.github/workflows/ci.yml](../.github/workflows/ci.yml)，以單一 `check` 工作在每次 push 至任一分支時於 `ubuntu-latest` 執行：先跨 git 歷史與工作區跑 `gitleaks`，再安裝 Node 24（`actions/setup-node@v7.2.0`）與最新版 `uv`（`astral-sh/setup-uv@v10.4.2`），最後執行檢查（原為 `npm run check` 含 Playwright 報告上傳；後已調整為 `npm run check:quick`，本機則以 `npm test`／`npm run check` 執行 Playwright E2E）。
  - 更新 [backend/tests/conftest.py](../backend/tests/conftest.py)（`pytest_configure`），在全新檢出環境下先建立 `--basetemp=.pytest_cache/tmp` 的上層目錄。
  - 更新 [e2e/activities-and-persistence.spec.ts](../e2e/activities-and-persistence.spec.ts)，在 SPA 導覽點擊後等待 `Deals` 與交易詳細頁標題出現，避免過場時誤配連結。
- **護欄改進循環（`harness` 分支）**：
  - 新增 [docs/IMPROVE.md](IMPROVE.md) 並於 [AGENTS.md](../AGENTS.md) 連結，讓護欄在 Deploy 階段完成審查修正後、合併前持續檢討更新。
- **深色模式（`dark-mode` 分支）**：
  - 在 [frontend/index.html](../frontend/index.html) 加入首次繪製前的同步主題初始化，並於 [frontend/src/theme.ts](../frontend/src/theme.ts) 集中管理主題狀態與 `localStorage` 儲存（`accountable-theme`，忽略 `prefers-color-scheme`），同時於 [frontend/src/test/setup.ts](../frontend/src/test/setup.ts) 隔離 Vitest 狀態。
  - 將剩餘寫死的淺色色碼抽離為 `:root` Token，並於 [frontend/src/theme.css](../frontend/src/theme.css) 定義 `:root[data-theme="dark"]`（`#04232E` 背景、`#000000` 面板與卡片、`#CDD8DB` Sea Mist 主文字、深色調 Pipeline 欄位、Sea Mist `Won` Token、調亮強調小字、高對比實心填色、`color-scheme: dark` 與 WCAG AA `>= 4.5:1` 文字對比），並從 [frontend/src/format.ts](../frontend/src/format.ts) 移除未使用的 `STAGE_COLORS`。
  - 在 [Layout.tsx](../frontend/src/components/Layout.tsx) 的 `+ New deal` 旁加入 `Dark`／`Light` 切換按鈕，並於 [Badges.tsx](../frontend/src/components/Badges.tsx)、[SalesFunnel.tsx](../frontend/src/features/dashboard/SalesFunnel.tsx)、[DashboardCharts.tsx](../frontend/src/features/dashboard/DashboardCharts.tsx)、[PipelinePage.tsx](../frontend/src/features/pipeline/PipelinePage.tsx)、[OrganizationsPage.tsx](../frontend/src/features/organizations/OrganizationsPage.tsx) 與 [OrganizationDetailPage.tsx](../frontend/src/features/organizations/OrganizationDetailPage.tsx) 全面改用集中 CSS Token。
  - 新增與更新 [theme.test.ts](../frontend/src/theme.test.ts)、[App.test.tsx](../frontend/src/App.test.tsx)、[Badges.test.tsx](../frontend/src/components/Badges.test.tsx)、[SalesFunnel.test.tsx](../frontend/src/features/dashboard/SalesFunnel.test.tsx)、[PipelinePage.test.tsx](../frontend/src/features/pipeline/PipelinePage.test.tsx) 與 [e2e/theme.spec.ts](../e2e/theme.spec.ts)，並於 [docs/changes/dark-mode/](changes/dark-mode/) 擷取範例資料截圖（`dashboard-light.png`、`dashboard-dark.png`、`pipeline-light.png`、`pipeline-dark.png`）。
  - **驗證結果**：6 組 `pytest` 套件（12 項測試通過，覆蓋率約 90%）、16 個 `vitest` 測試檔（42 項測試通過，覆蓋率約 93.5%）與 7 個 Playwright E2E 測試檔（7 項測試通過，零 console／page 錯誤）全數通過 `npm run check`。
- **專案子代理（`subagents` 分支）**：
  - 新增 [.agents/agents/reviewer.md](../.agents/agents/reviewer.md)（`model: flash`、`subagent: true`、`mainAgent: false`、`commandExecutionPolicy: sandbox`）：嚴格唯讀的程式碼與規格審查者，依 [REVIEW.md](REVIEW.md)、[STANDARDS.md](STANDARDS.md) 與 [spec.md](spec.md) 檢查分支／提交變更，依嚴重度回報 `Important` 與最多五項 `Nits`。
  - 透過 [.agents/reviewer-hooks.json](../.agents/reviewer-hooks.json) 與 [scripts/agent-guard-readonly.mjs](../scripts/agent-guard-readonly.mjs)（實作於 [scripts/agent-hooks.mjs](../scripts/agent-hooks.mjs) 的 `readonlyCommandGuardReply`，由 [scripts/agent-hooks.test.mjs](../scripts/agent-hooks.test.mjs) 測試覆蓋）強制限制 `reviewer` 僅能執行唯讀指令（允許 `git diff`、`git log`、`git show`、`git grep`、`grep`、`rg` 與唯讀 PowerShell 查詢，阻擋寫入指令、重導向與子殼層）。
  - 新增 [.agents/agents/ui-check.md](../.agents/agents/ui-check.md)（`model: flash`、`subagent: true`、`mainAgent: false`）：唯讀的 UI 與品牌檢查者，透過 Playwright MCP 伺服器（設定於 [.agents/mcp_config.json](../.agents/mcp_config.json) 的 `playwright`）依 `brand` 技能與 [spec.md](spec.md) 檢查淺色與深色模式頁面，截圖嚴格存於 `.playwright-mcp/`。
- **依產品領域拆分規格與文件繁體中文化（`multi-user` 分支）**：僅調整文件，未修改程式碼。
  - 保留 [docs/spec.md](spec.md) 為全產品簡短總覽與索引，並將詳細規格拆分至 `docs/specs/` 下的領域檔案（[architecture.md](specs/architecture.md)、[shell-and-brand.md](specs/shell-and-brand.md)、[dashboard.md](specs/dashboard.md)、[organizations.md](specs/organizations.md)、[contacts.md](specs/contacts.md)、[deals.md](specs/deals.md) 與 [activities.md](specs/activities.md)），未更動規格原意。
  - 更新 [AGENTS.md](../AGENTS.md)：先讀 `docs/spec.md`，再只讀本次變更觸及的 `docs/specs/` 領域檔案並同步更新；同時明訂對話回覆與寫入 `docs/` 的專案文件一律使用繁體中文，保留程式碼識別字、API 欄位／路徑與既有的英文介面文案原樣。
  - 更新 [REVIEW.md](REVIEW.md)，使規格比對與涵蓋度檢查涵蓋 `docs/spec.md` 與受影響的 `docs/specs/` 領域檔案。
  - 將現行專案文件（[AGENTS.md](../AGENTS.md)、[spec.md](spec.md)、`docs/specs/*.md`、[REVIEW.md](REVIEW.md)、[STANDARDS.md](STANDARDS.md)、[IMPROVE.md](IMPROVE.md)、[TECH_STACK.md](TECH_STACK.md)、[STATUS.md](STATUS.md) 與 [docs/changes/multi-user/intent.md](changes/multi-user/intent.md)）全面翻譯為繁體中文。
- **撰寫 `multi-user` 變更目標規格設計（`multi-user` 分支）**：僅更新規格文件作為設計依據，尚未修改程式碼。
  - 新增領域規格 [docs/specs/auth.md](specs/auth.md)（Supabase Auth 登入、逐次 Token 驗證、紀錄歸屬、登入畫面與離線測試驗證模式）與 [docs/specs/search.md](specs/search.md)（跨實體名稱搜尋與頂部列即時下拉清單）。
  - 依 [docs/changes/multi-user/intent.md](changes/multi-user/intent.md) 與品牌指南同步更新 [docs/spec.md](spec.md) 及 `docs/specs/` 全部領域檔（[architecture.md](specs/architecture.md)、[shell-and-brand.md](specs/shell-and-brand.md)、[organizations.md](specs/organizations.md)、[contacts.md](specs/contacts.md)、[deals.md](specs/deals.md)、[activities.md](specs/activities.md)、[dashboard.md](specs/dashboard.md)）。
- **實作 `multi-user` 變更（登入驗證、Postgres／Migrations、紀錄歸屬、全域搜尋、使用者選單與 Render 部署）**：
  - **階段一（登入驗證、資料庫、歸屬與部署）**：
    - 新增後端相依套件（`psycopg[binary]`、`alembic`、`PyJWT[crypto]`、`python-dotenv`）與前端相依套件（`@supabase/supabase-js`）。
    - 建立 [backend/config.py](../backend/config.py)、[alembic.ini](../alembic.ini) 與 [backend/migrations/](../backend/migrations/)（`0001_initial_schema`、`0002_add_attribution_columns`、`0003_enable_rls`），更新 [backend/db.py](../backend/db.py)（`created_by`／`updated_by`、Postgres URL 正規化、`pool_pre_ping=True`、SQLite Unicode `LOWER` 與跳脫萬用字元的 `case_insensitive_contains`）及 [backend/seed.py](../backend/seed.py)（全部範例資料寫入 `Sample data`）。
    - 建立 [backend/auth.py](../backend/auth.py)（Supabase JWKS 非對稱本地驗簽、舊版 HS256 `/auth/v1/user` 退回驗證、四層顯示名稱解析、公開 `GET /api/auth/config` 與僅測試模式啟用的 `POST /api/auth/test-login`），保護全部 CRM 路由並強制由驗證後 token 寫入歸屬（刪除解除關聯不覆寫關聯紀錄 `updated_by`）。
    - 更新 [backend/main.py](../backend/main.py)（啟動自動執行 migrations、掛載 `EXTRA_ROUTERS`、提供 `frontend/dist` 靜態資源與 SPA 退回、未知 `/api/*` 一律回傳 `404` JSON），新增 [render.yaml](../render.yaml)、[scripts/dev-test-auth.mjs](../scripts/dev-test-auth.mjs)、更新 [package.json](../package.json)、[scripts/test.mjs](../scripts/test.mjs)、[playwright.config.ts](../playwright.config.ts) 與 [.agents/agents/ui-check.md](../.agents/agents/ui-check.md)。
    - 更新 [frontend/src/api.ts](../frontend/src/api.ts)（匯出 `apiRequest`／`toQuery`、自動附帶 Bearer token 與 `401` 清除 session 回呼），建立 [frontend/src/features/auth/](../frontend/src/features/auth/)（`authClient.ts`、`AuthContext.tsx`、`SignInPage.tsx`／`SignInPage.css`）與 [frontend/src/App.tsx](../frontend/src/App.tsx) 全路由驗證守門，並於三個詳細頁與 [Timeline.tsx](../frontend/src/components/Timeline.tsx) 呈現歸屬資訊；新增 [e2e/auth.setup.ts](../e2e/auth.setup.ts) 與 [e2e/auth.spec.ts](../e2e/auth.spec.ts)。
  - **階段二（全域搜尋）**：
    - 建立 [backend/crm/search.py](../backend/crm/search.py)（`GET /api/search?q=...`，僅比對名稱、不分大小寫且 SQLite／Postgres 一致、每組依名稱 A–Z 上限 5 筆）並由 [backend/crm/__init__.py](../backend/crm/__init__.py) 匯出 `EXTRA_ROUTERS`。
    - 建立 [frontend/src/features/search/](../frontend/src/features/search/)（`searchApi.ts`、`GlobalSearch.tsx`／`GlobalSearch.css`：防抖與 `AbortController` 取消過期請求、分組下拉、鍵盤導航、`Escape` 與外部點擊關閉）及 [e2e/search.spec.ts](../e2e/search.spec.ts)，並掛載於 [Layout.tsx](../frontend/src/components/Layout.tsx)。
  - **階段三（使用者選單與 `System` 主題）**：
    - 更新 [frontend/index.html](../frontend/index.html)、[frontend/src/theme.ts](../frontend/src/theme.ts)（`ThemeProvider` 預設 `System` 並即時監聽 `prefers-color-scheme`）、[frontend/src/main.tsx](../frontend/src/main.tsx) 與 [frontend/src/test/setup.ts](../frontend/src/test/setup.ts)。
    - 建立 [frontend/src/features/user-menu/](../frontend/src/features/user-menu/)（`UserMenu.tsx`／`UserMenu.css`：姓名縮寫按鈕、身分摘要、`Light`／`Dark`／`System` 切換與 `Sign out`），更新 [Layout.tsx](../frontend/src/components/Layout.tsx)、[theme.css](../frontend/src/theme.css)、[App.test.tsx](../frontend/src/App.test.tsx) 與 [e2e/theme.spec.ts](../e2e/theme.spec.ts)，並同步更新 [TECH_STACK.md](TECH_STACK.md)。
  - **審查修正（`multi-user` 分支）**：
    - 更新 [render.yaml](../render.yaml) 的 `startCommand` 加上 `--no-sync`（`uv run --no-sync uvicorn ...`），避免 Render 容器啟動時重新同步 `dev` 依賴套件。
    - 修正 [backend/db.py](../backend/db.py) 的 `run_migrations` 未版本化資料庫對齊邏輯，當已有 `created_by` 欄位時改為 stamp 至 `0002_add_attribution_columns`（而非 `"head"`），確保後續會執行 `0003_enable_rls` 啟用 RLS，並於 [test_migrations_and_db.py](../backend/tests/test_migrations_and_db.py) 補上回歸測試。
  - **護欄改進（`multi-user` 分支，依 `docs/IMPROVE.md`）**：
    - 更新 [scripts/test.mjs](../scripts/test.mjs)：為每次測試執行配置獨立的 `pytest` `--basetemp`、`COVERAGE_FILE` 與 `vitest` `--coverage.reportsDirectory` 並於結束時清理，消除多個代理／`Stop` hook 與背景測試同時執行時在 Windows 搶用 `.pytest_cache/tmp`、`.coverage` 或 `frontend/coverage/.tmp` 的衝突；同時納入 `node --test scripts/agent-hooks.test.mjs`，讓護欄 hooks 單元測試自動納入 `npm test`、`npm run check:quick` 與 CI。
    - 將 [.github/workflows/ci.yml](../.github/workflows/ci.yml) 與 `main` 同步為 `npm run check:quick`（移除 Playwright 報告上傳步驟），並清理 [pyproject.toml](../pyproject.toml) 過時的 `local-first` 描述。
    - 更新 [AGENTS.md](../AGENTS.md)（補充 CI 僅執行 `npm run check:quick`、單元測試 < 1 秒與 `npm run dev:test-auth` 離線瀏覽器檢查流程）、[REVIEW.md](REVIEW.md)（補上 migration 升級鏈、部署建置／啟動一致性與 Postgres `public` 資料表 RLS 檢查規則）以及 [IMPROVE.md](IMPROVE.md)（將部署／外部服務實測、子代理／hooks 互動與 `main` 同步檢核納入改進流程）。
  - **獨立審查修正（`multi-user` 分支，依 `docs/INDEPENDENT_REVIEW.md` 全部 15 項 Important）**：
    - **後端資料庫、遷移、鎖定與驗證**：在 [backend/db.py](../backend/db.py) 為 Postgres 引擎停用自動 prepared statements（`prepare_threshold=None`）以相容 Supabase Transaction Pooler、在 `run_migrations` 逐表核對四張核心資料表的 `created_by`／`updated_by` 欄位、以 `func.replace(func.lower(...), "ς", "σ")` 統一希臘文尾碼 sigma 大小寫比對，並實作 `serialized_write_transaction`（Postgres 採 `pg_advisory_xact_lock`、SQLite 採執行緒鎖）供 [backend/seed.py](../backend/seed.py) 與 [backend/crm/deals.py](../backend/crm/deals.py) 序列執行初始 seed 與交易新增／編輯／拖曳／刪除；在 [backend/auth.py](../backend/auth.py) 將顯示名稱截斷至 255 字元，並將 Supabase JWKS／`/auth/v1/user` 網路與上游 5xx 故障改回傳 `503`（不觸發登出）。
    - **前端驗證、詳細頁、全域搜尋與測試效能**：在 [frontend/src/features/auth/authClient.ts](../frontend/src/features/auth/authClient.ts) 改以 `{ scope: 'local' }` 登出並處理回傳錯誤；在 [frontend/src/api.ts](../frontend/src/api.ts) 與 [frontend/src/features/auth/AuthContext.tsx](../frontend/src/features/auth/AuthContext.tsx) 比對送出請求時的 token 以忽略過期使用者的晚到 `401`，並支援登入設定載入失敗後於提交表單時重試；在 [DealDetailPage.tsx](../frontend/src/features/deals/DealDetailPage.tsx)、[OrganizationDetailPage.tsx](../frontend/src/features/organizations/OrganizationDetailPage.tsx) 與 [ContactDetailPage.tsx](../frontend/src/features/contacts/ContactDetailPage.tsx) 以 `key={id}` 於切換紀錄 ID 時立即重設畫面狀態；在 [GlobalSearch.tsx](../frontend/src/features/search/GlobalSearch.tsx) 阻止搜尋中以 `Enter` 選取舊結果並於服務錯誤時顯示錯誤橫幅；在 [frontend/vite.config.ts](../frontend/vite.config.ts) 調整 `pool: 'threads'`、`maxWorkers: 4` 與 `css: false`，使全部前端單元測試於本機皆低於 1 秒。
