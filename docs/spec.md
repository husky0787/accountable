# Accountable — 產品規格書

這份文件是 Accountable 現況的簡短總覽，並附有 [`docs/specs/`](specs/) 內各領域詳細規格檔的索引。`docs/spec.md` 與 `docs/specs/` 共同構成整個產品的唯一權威描述。每次變更都必須同步更新受影響的檔案，讓合併後的文件依然精確描述產品現況。規格未描述到的程式碼不應該存在。

## 1. 問題與產品定位

### 1.1 問題

小型企業常把客戶與銷售資訊分散記錄在試算表、收件匣與人腦裡。沒人能一眼看清我們往來的公司有哪些、聯絡人是誰、銷售漏斗裡有哪些交易、上次與客戶互動了什麼，或是接下來該跟進什麼事項。

### 1.2 產品現況

Accountable 是一套企業管理系統：從銷售 CRM 起步，未來將逐步擴展成涵蓋 ERP 的完整 Business OS。目前它是一款為單一使用者設計、在本機電腦執行的完整銷售 CRM——就像一套私人的 Salesforce，把日常 CRM 核心工作做到位，同時呈現俐落、現代、專業且順手的使用體驗。

- **使用者**：一位業務人員，每天在自己的筆電或桌機上使用 Accountable，不牽涉其他系統。
- **五大功能區**：**Dashboard**、**Organizations**、**Contacts**、**Deals** 與 **Pipeline**。
- **四種紀錄類型**：**Organization**、**Contact**、**Deal** 與 **Activity**。
- 所有變更皆保存在本機 SQLite 資料庫中，重新整理瀏覽器或重啟應用程式後資料仍會保留；使用時不需要網路連線。
- 首次啟動時會自動載入擬真範例資料填滿每個畫面，並可透過單一指令重設回這份範例資料。
- 預設為淺色模式，所有功能區皆支援切換深色模式，並將選擇記憶在瀏覽器中。

### 1.3 尚未包含的功能

- 登入驗證、使用者帳號、多人共享資料，或紀錄「由誰執行操作」。
- 從執行本機以外的任何裝置或網路存取。
- 自動跟隨裝置系統的深色模式設定，或手機版面配置（本產品專為筆電與桌機螢幕設計）。
- AI 功能；電子郵件、行事曆或電話整合；Webhooks。
- 美元（`$`）以外的幣別。
- Dashboard 以外的報表、標籤（tags）、自訂欄位、修改 Pipeline 階段，以及資料匯入或匯出。

---

## 2. 規格索引

請先閱讀 `docs/spec.md`，再只閱讀本次變更所觸及的 `docs/specs/` 領域檔案：

- [架構、指令與共用規則](specs/architecture.md)：前後端技術棧、啟動流程、指令、測試、共用資料模型與 API 慣例（含 `GET /api/health`）、驗證總覽與範例資料。
- [App Shell、品牌與視覺設計](specs/shell-and-brand.md)：共用畫面互動規範、頂部列 App Shell、主題切換、字體、淺色／深色色彩 Token 與視覺設計規則。
- [Dashboard](specs/dashboard.md)：Dashboard API（`GET /api/dashboard`）與 Dashboard 畫面（KPI、Sales funnel、月度圖表、Follow-ups 與 Recent activity）。
- [Organizations](specs/organizations.md)：`organizations` 資料表、刪除與網站驗證規則、Organizations API、列表頁與詳細頁。
- [Contacts](specs/contacts.md)：`contacts` 資料表、Lead 狀態、刪除規則、Contacts API、列表頁與詳細頁。
- [Deals & Pipeline](specs/deals.md)：`deals` 資料表、階段機率、結案規則、Open pipeline 與預期營收、逾期交易、Pipeline 排序、刪除規則、Deals API（含 `PATCH /api/deals/{id}/move`）、Deals 頁面與 Pipeline 看板。
- [Activities & Timelines](specs/activities.md)：`activities` 資料表、自動階段變更紀錄、手動活動紀錄、Follow-ups、刪除規則、Activities API 與 Contact／Deal 時間軸。
