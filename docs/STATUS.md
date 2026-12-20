# Accountable — 專案狀態

**Accountable Sales CRM**（MVP、品質護欄與淺色／深色主題）已完成實作，並通過後端單元測試、前端單元測試、Playwright 端對端測試以及真實瀏覽器走查驗證。

## 執行、重設資料與測試方式

所有指令皆從專案根目錄執行（在 Mac、Linux 與 Windows 上皆適用）：

- **啟動應用程式（同時啟動後端與前端）**：

  ```bash
  npm run dev
  ```

  前端開於 `http://127.0.0.1:5173`，FastAPI 後端開於 `http://127.0.0.1:8000`。當本機 SQLite 資料庫（`backend/accountable.db`）為新建或空白時，啟動會自動載入範例資料。

- **重設資料庫為範例資料**：

  ```bash
  npm run seed
  ```

  清空所有資料表並還原初始範例資料（6 筆 organizations、12 筆 contacts、18 筆涵蓋 6 個階段的 deals，以及 22 筆含即將到期與逾期跟進事項的 activities）。

- **執行全部測試（後端 `pytest` + 前端 `vitest` + Playwright E2E，單元測試覆蓋率 >= 80%）**：

  ```bash
  npm test
  ```

  使用隔離的暫存 SQLite 資料庫，絕不會修改 `backend/accountable.db` 中的正式資料，並會自動啟動測試用的前後端伺服器。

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
  - 新增 [.github/workflows/ci.yml](../.github/workflows/ci.yml)，以單一 `check` 工作在每次 push 至任一分支時於 `ubuntu-latest` 執行：先跨 git 歷史與工作區跑 `gitleaks`，再安裝 Node 24（`actions/setup-node@v7.2.0`）與最新版 `uv`（`astral-sh/setup-uv@v10.4.2`），最後使用內建 Google Chrome 執行 `npm run check`，失敗時上傳 Playwright 報告（`playwright-report/` 與 `test-results/`）。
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
- **撰寫 `multi-user` 實作計畫（`multi-user` 分支）**：僅撰寫計畫文件，尚未修改程式碼。
  - 新增 [docs/changes/multi-user/plan.md](changes/multi-user/plan.md)，依三階段（登入驗證與資料庫 → 全域搜尋 → 使用者選單）與零檔案重疊的多代理分組方式規劃變更檔案、新增相依套件理由、工作順序、風險與單元／E2E 驗證清單。
