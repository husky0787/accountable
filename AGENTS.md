# Accountable

補充說明：這個專案屬於 Ed Donner 課程的一部分。如果學員需要協助，請閱讀 `course/for_agents/`。

## 文件位置

- `docs/spec.md`：請先閱讀這份文件。它是目前整個產品的簡短總覽，並附有 `docs/specs/` 各領域規格檔的索引。讀完 `docs/spec.md` 後，只閱讀本次變更所觸及的 `docs/specs/` 領域檔案。`docs/spec.md` 與 `docs/specs/` 共同構成產品行為的唯一權威依據。
- `docs/TECH_STACK.md`：技術棧說明
- `docs/STATUS.md`：目前的開發進度與已完成項目
- `docs/REVIEW.md`：每次變更都必須遵守的審查政策
- `docs/STANDARDS.md`：每次變更都必須遵守的程式碼規範

## 變更流程

- 每個變更都有自己的資料夾 `docs/changes/<branch name>/`，以 git 分支名稱命名，內含 `intent.md`（為什麼與做什麼）和 `plan.md`（怎麼做）。
- 只閱讀當前變更的資料夾（即目前所在分支的資料夾）。不要閱讀其他變更資料夾：那些屬於歷史紀錄，而 `docs/spec.md` 與 `docs/specs/` 已經描述了它們所建立的功能。
- 在同一次變更中，同步更新 `docs/spec.md` 與受影響的 `docs/specs/` 領域檔案，讓合併後的文件能準確反映加入該變更後的產品狀態。
- 在部署階段（Deploy），完成審查修正之後、合併之前，依照 `docs/IMPROVE.md` 執行。

## 測試與檢查

- 在專案根目錄執行 `npm test`，以全離線模式（不讀取 `.env`、不連線 Supabase）執行代理 hooks 測試（`scripts/agent-hooks.test.mjs`）、後端單元測試（`pytest`，覆蓋率 >= 80%）、前端單元測試（`vitest`，覆蓋率 >= 80%）與 Playwright 端對端測試；每一項單元測試在本機皆須於 1 秒以內完成。只要任一測試套件失敗，就會回傳非零結束碼。
- 在專案根目錄執行 `npm run check`，以驗證機密掃描（`gitleaks`）、格式檢查（`ruff format`、`prettier`）、Lint 與最大圈複雜度 15（`ruff check`、`eslint`）、型別檢查（`ty`、`tsc`）以及 `npm test`（含 >= 80% 單元測試覆蓋率）。使用 `npm run check:quick` 可執行上述所有檢查但不跑 Playwright 端對端測試；使用 `npm run format` 可自動修正格式。
- GitHub Actions CI（`.github/workflows/ci.yml`）會在每次 push 時執行 `npm run check:quick`（不含 Playwright 端對端測試）；本機請執行 `npm run check` 或 `npm test` 以包含端對端測試。
- 在 Playwright 端對端測試中，對導覽列 role 查詢應限定範圍或加上 `{ exact: true }`，並在 SPA 導覽點擊後等待目標頁標題或 URL 就緒，避免誤配到尚未卸載的連結，或是共用測試資料庫中前幾個測試所建立的資料。
- 對於 UI 變更，在 `npm run check` 通過之後，還必須在真實瀏覽器中開啟執行中的應用程式，逐項確認目前 `intent.md` 中的視覺與互動成功標準：離線 UI 與品牌檢查（含 `ui-check` 子代理）使用 `npm run dev:test-auth`；涉及 Supabase 連線或 Render 單一服務驗證時，使用 `npm run dev` 或 `npm run build` 後搭配 `npm start`。

完成一項工作後，請更新 `docs/STATUS.md`。

## 語言規範

- 回覆使用者以及撰寫或更新專案文件（包含 `docs/` 下的規格、意圖、計畫、審查政策、規範與狀態檔等），一律使用繁體中文（台灣常用正體中文用語）。
- 撰寫文件時，請保留程式碼識別字、指令、檔案路徑、環境變數、API 路徑與欄位名稱、資料庫欄位與列舉值，以及應用程式既有的英文介面文案原樣（例如 `Dashboard`、`Overdue`、`+ New deal`、`Sample data`），以確保規格與程式及測試一致。
