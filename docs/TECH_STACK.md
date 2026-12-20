本專案採用以下高階技術棧：

1. 前端（`frontend/`）：Node.js 26（現行 LTS，24 以上皆可）／TypeScript，搭配 React 19 與 Vite，使用 `@supabase/supabase-js` 處理 Email／密碼登入驗證（瀏覽器僅持有 publishable key）
2. 後端（`backend/`）：Python 3.12，使用 `uv` 管理套件，搭配 FastAPI、SQLAlchemy Core（不寫原始 SQL）、`psycopg[binary]`（Postgres 驅動）、`alembic`（版本化資料庫 migrations）、`PyJWT[crypto]`（Supabase JWKS 驗簽與離線測試模式 token 驗證）與 `python-dotenv`，並將 `pyproject.toml` 與 `uv.lock` 放在專案根目錄

前端透過後端的 JSON API 取得資料（每次請求附加 `Authorization: Bearer <token>`）。正式與共享開發環境將資料存放在 Supabase 上的 Postgres，透過啟動時自動執行的 Alembic migrations 維護結構，並在資料庫為空時自動填入範例資料（歸屬標示為 `Sample data`）；測試環境維持使用各自獨立的暫存 SQLite 資料庫與離線測試驗證模式。

優先選用成熟、社群維護良好的函式庫而非自行手刻，例如資料表格、圖表、拖曳式 Pipeline 看板、資料庫 migrations 與認證用戶端；成熟套件已經做得很好的功能不要重造輪子。

應用程式以單一 Render 免費方案 Web Service 部署（設定於專案根目錄的 `render.yaml`）：由 FastAPI 同時提供建置好的前端靜態檔（`frontend/dist`）與 `/api` 路由；Supabase 環境設定（`DATABASE_URL`、`SUPABASE_URL`、`SUPABASE_PUBLISHABLE_KEY`）於本機存放在 git 忽略的 `.env`，部署時於 Render 後台填入。

所有指令皆定義在專案根目錄的 `package.json` npm scripts 中，並將 `frontend/` 設為 npm workspace，讓指令在 Mac、Linux 與 Windows 上的執行方式一致：

- `npm run dev`：同時啟動後端與前端開發伺服器（使用 `.env` 中的 Supabase 設定）
- `npm run dev:test-auth`：以隔離暫存 SQLite 與離線測試驗證模式啟動前後端（供 `ui-check` 與本機離線開發使用）
- `npm run build` 與 `npm start`：建置 `frontend/dist` 並以單一 FastAPI 行程模擬 Render 啟動方式
- `npm test`：執行全部測試，只要任一測試失敗就會報錯
- `npm run check`／`npm run check:quick`：執行機密掃描、格式、Lint（複雜度 <= 15）、型別檢查與測試（覆蓋率 >= 80%）
- `npm run seed`：將資料庫重設為範例資料

啟動方式詳見 `docs/STATUS.md`。`README.md` 是課程本身的指南，請保持原樣不要更動。

測試涵蓋以下三層：

1. 前端單元測試，使用 Vitest
2. 後端單元測試，使用 pytest
3. 瀏覽器端對端測試（位於 `e2e/`），使用 Playwright Test（`@playwright/test`）搭配本機已安裝的 Google Chrome（未安裝時退回 Microsoft Edge）。測試會自行啟動應用程式，因此執行 `npm test` 時不需要額外手動開服。

所有測試都使用獨立的暫存 SQLite 資料庫與離線測試驗證模式，絕不讀取 `.env` 或連線至 Supabase，也不會更動正式資料；CI 無須任何機密設定。
