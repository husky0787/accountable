本專案採用以下高階技術棧：

1. 前端（`frontend/`）：Node.js 26（現行 LTS，24 以上皆可）／TypeScript，搭配 React 與 Vite
2. 後端（`backend/`）：Python 3.12，使用 `uv` 管理套件，搭配 FastAPI，並將 `pyproject.toml` 與 `uv.lock` 放在專案根目錄

前端透過後端的 JSON API 取得資料。後端將資料存放在本地 SQLite 資料庫檔案中，使用 SQLAlchemy Core（不寫原始 SQL），並在資料庫為新建狀態時自動填入範例資料。

優先選用成熟、社群維護良好的函式庫而非自行手刻，例如資料表格、圖表與拖曳式 Pipeline 看板；成熟套件已經做得很好的功能不要重造輪子。

目前先在本機執行；之後將改由 Supabase 提供登入驗證與資料庫，並部署至 Render。

所有指令皆定義在專案根目錄的 `package.json` npm scripts 中，並將 `frontend/` 設為 npm workspace，讓指令在 Mac、Linux 與 Windows 上的執行方式一致：

- `npm run dev`：同時啟動後端與前端
- `npm test`：執行全部測試，只要任一測試失敗就會報錯
- `npm run seed`：將資料庫重設為範例資料

啟動方式詳見 `docs/STATUS.md`。`README.md` 是課程本身的指南，請保持原樣不要更動。

測試涵蓋以下三層：

1. 前端單元測試，使用 Vitest
2. 後端單元測試，使用 pytest
3. 瀏覽器端對端測試（位於 `e2e/`），使用 Playwright Test（`@playwright/test`）搭配本機已安裝的 Google Chrome。測試會自行啟動應用程式，因此執行 `npm test` 時不需要額外手動開服。

所有測試都使用獨立的測試資料庫，因此執行測試絕不會更動你的正式資料。
