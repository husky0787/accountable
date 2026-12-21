# 審查政策（Review Policy）

每次變更在合併前都必須依據本政策進行審查。審查者（reviewer）只回報發現的問題，不修改任何程式碼。

## 審查輪次

對每次變更分別進行以下每一項獨立檢查：

- **錯誤（Bugs）**：程式碼是否確實達成預期功能，包含異常與錯誤情境的處理、資料庫 migration 升級鏈與未版本化舊資料庫對齊邏輯，以及部署設定（如 `render.yaml`）建置與啟動指令的一致性（例如 `--no-dev` 建置搭配 `--no-sync` 啟動）。
- **安全性（Security）**：沒有任何機密資訊或個人資料外洩，且沒有人能執行超出權限的操作；使用者身分與紀錄歸屬一律取自驗證後的 token，且新增或異動 Postgres `public` schema 資料表的 migration 須啟用 Row-Level Security（RLS，不開放 `anon`／`authenticated` policy）。
- **符合規格與計畫（Matches spec and plan.md）**：對照 `docs/spec.md`、受影響的 `docs/specs/` 領域規格檔以及本次變更的 `plan.md` 進行檢查——變更必須完整實作文件所述內容，不多也不少，且不得意外破壞未更動的既有行為或外觀（例如既有淺色模式 Token 或 UI 可讀性／對比度）。
- **規格完整涵蓋（Described by the spec）**：標出任何未被 `docs/spec.md` 與相關 `docs/specs/` 領域檔案描述到的程式碼，並確認所有受本次變更影響的領域規格檔都已隨程式碼同步更新。
- **程式碼規範（Standards）**：依 `docs/STANDARDS.md` 檢查本次變更。

## Important（重要問題）

Important 等級的問題必須在合併前修正。若變更破壞了原本應正常運作的行為、導致資料外洩，或違反 `AGENTS.md` 中的規則，即屬於 Important。

## Nits（小建議）

Nit 屬於風格或命名等細微建議，不會阻擋合併。每次審查最多回報五項。
