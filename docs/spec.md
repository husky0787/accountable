# Accountable — 產品規格書

這份文件是 Accountable 現況的簡短總覽，並附有 [`docs/specs/`](specs/) 內各領域詳細規格檔的索引。`docs/spec.md` 與 `docs/specs/` 共同構成整個產品的唯一權威描述。每次變更都必須同步更新受影響的檔案，讓合併後的文件依然精確描述產品現況。規格未描述到的程式碼不應該存在。

## 1. 問題與產品定位

### 1.1 問題

小型企業常把客戶與銷售資訊分散記錄在試算表、收件匣與人腦裡。沒人能一眼看清我們往來的公司有哪些、聯絡人是誰、銷售漏斗裡有哪些交易、上次與客戶互動了什麼、是誰新增或修改了紀錄，或是接下來該跟進什麼事項。

### 1.2 產品現況

Accountable 是一套企業管理系統：從銷售 CRM 起步，未來將逐步擴展成涵蓋 ERP 的完整 Business OS。目前它是一款供小型團隊在網頁上共享使用的完整銷售 CRM——就像一套輕量俐落的團隊版 Salesforce，把日常 CRM 核心工作做到位，同時呈現現代、專業且順手的使用體驗。

- **使用者與登入**：小型團隊成員在網頁上共用同一個 Accountable，各自使用 Email 與密碼透過 Supabase Auth 登入（不設註冊頁，由管理員於 Supabase 後台新增帳號）。未登入時所有頁面顯示登入畫面，所有 CRM API 路由皆拒絕存取；所有已登入成員都能協作處理全部資料。
- **五大功能區與頂部工具**：**Dashboard**、**Organizations**、**Contacts**、**Deals** 與 **Pipeline**；頂部列提供依類型分組的即時全域搜尋，以及點擊使用者姓名縮寫開啟的使用者選單（主題切換與登出）。
- **四種紀錄類型與歸屬**：**Organization**、**Contact**、**Deal** 與 **Activity**。每筆紀錄皆記錄新增者與最後修改者：詳細頁顯示新增者與最後修改者，活動時間軸顯示每筆活動的新增者，預先載入的範例資料標示為 `Sample data`。
- **資料與部署**：正式資料保存在 Supabase 上的 Postgres（透過 SQLAlchemy Core 與啟動時自動執行的資料庫 migrations 管理），並以單一 Web Service 部署到 Render 免費方案（由 FastAPI 同時提供建置好的前端與 API）。正式執行時需要網路連線以存取 Supabase；所有測試維持使用各自獨立的 SQLite 資料庫與離線驗證模式，無須網路或任何機密設定。
- **範例資料**：首次啟動且資料庫為空時，會自動載入擬真範例資料填滿每個畫面（歸屬標示為 `Sample data`），亦可透過單一指令重設回這份範例資料。
- **色彩主題**：使用者選單提供 `Light`、`Dark` 與 `System` 三種主題選擇，未儲存偏好時預設為 `System`（跟隨裝置外觀設定），選擇會記憶在瀏覽器中。

### 1.3 尚未包含的功能

- 角色與權限控管（所有已登入成員都能執行全部操作）。
- 自助註冊（sign-up）頁面、Google 第三方登入、Magic Links 或重設密碼功能。
- 將舊有本機 SQLite 檔案中的資料搬移到 Supabase（Supabase 直接從範例資料開始）。
- 手機版面配置（本產品專為筆電與桌機螢幕設計）。
- AI 功能；電子郵件、行事曆或電話整合；Webhooks。
- 美元（`$`）以外的幣別。
- Dashboard 以外的報表、標籤（tags）、自訂欄位、修改 Pipeline 階段，以及資料匯入或匯出。

---

## 2. 規格索引

請先閱讀 `docs/spec.md`，再只閱讀本次變更所觸及的 `docs/specs/` 領域檔案：

- [架構、指令與共用規則](specs/architecture.md)：前後端技術棧、Supabase Postgres 與啟動 migrations、Render 單一服務部署（`render.yaml`）、指令、離線測試與效能要求、共用資料模型與 API 慣例、驗證總覽與範例資料。
- [登入驗證、使用者與紀錄歸屬](specs/auth.md)：Supabase Auth Email／密碼登入、Token 逐次驗證、公開與受保護端點、使用者顯示名稱與縮寫規則、紀錄歸屬（`created_by`／`updated_by`／`Sample data`）、登入畫面設計，以及測試與 `ui-check` 離線驗證模式。
- [全域搜尋](specs/search.md)：跨實體名稱搜尋規則（不分大小寫、SQLite 與 Postgres 一致）、`GET /api/search` 與頂部列分組即時下拉清單。
- [App Shell、品牌與視覺設計](specs/shell-and-brand.md)：共用畫面互動規範、頂部列 App Shell、使用者縮寫選單、`Light`／`Dark`／`System` 主題切換、字體、淺色／深色色彩 Token 與視覺設計規則。
- [Dashboard](specs/dashboard.md)：Dashboard API（`GET /api/dashboard`）與 Dashboard 畫面（KPI、Sales funnel、月度圖表、Follow-ups 與 Recent activity）。
- [Organizations](specs/organizations.md)：`organizations` 資料表（含歸屬欄位）、刪除與網站驗證規則、Organizations API、列表頁與詳細頁。
- [Contacts](specs/contacts.md)：`contacts` 資料表（含歸屬欄位）、Lead 狀態、刪除規則、Contacts API、列表頁與詳細頁。
- [Deals & Pipeline](specs/deals.md)：`deals` 資料表（含歸屬欄位）、階段機率、結案規則、Open pipeline 與預期營收、逾期交易、Pipeline 排序、刪除規則、Deals API（含 `PATCH /api/deals/{id}/move`）、Deals 頁面與 Pipeline 看板。
- [Activities & Timelines](specs/activities.md)：`activities` 資料表（含歸屬欄位）、自動階段變更紀錄、手動活動紀錄、Follow-ups、刪除規則、Activities API 與 Contact／Deal 時間軸。
