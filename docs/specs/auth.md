# 登入驗證、使用者與紀錄歸屬

本文件屬於 [Accountable 產品規格書](../spec.md) 的一部分。關於頂部列使用者選單與視覺 Token 請見 [App Shell、品牌與視覺設計](shell-and-brand.md)，關於環境變數與離線測試架構請見 [架構、指令與共用規則](architecture.md)。

## 驗證架構與設定（Supabase Auth）

- 登入採用 **Supabase Auth** 的 Email 與密碼驗證。
- **不提供自助註冊頁面**，也不支援 Google 第三方登入、Magic Links 或重設密碼；所有成員帳號皆由管理員在 Supabase 後台儀表板新增。
- **不區分角色與權限**：所有已登入成員都能檢視與操作全部資料（organizations、contacts、deals 與 activities）。
- **金鑰邊界**：
  - 環境設定存放於 git 忽略的 `.env`（部署於 Render 時則在 Render 後台填入環境變數），包含 `DATABASE_URL`、`SUPABASE_URL` 與 `SUPABASE_PUBLISHABLE_KEY`。
  - 瀏覽器端僅持有公開的 `SUPABASE_URL` 與 `SUPABASE_PUBLISHABLE_KEY`，絕不接觸資料庫連線字串或任何機密／service-role 金鑰。
- **後端逐次驗證（Stateless Verification）**：
  - 前端在呼叫受保護 API 時附加 `Authorization: Bearer <access_token>` 標頭。
  - 後端在每一次受保護請求皆驗證 token 的有效性（簽章、發行者、對象與過期時間），並**一律從驗證後的 token 取得使用者身分**，絕不採信請求主體、查詢參數或自訂標頭中由用戶端傳入的使用者欄位。

## 路由保護與公開端點

- **前端路由**：
  - 未登入時，造訪應用程式的**任何網址**皆顯示登入畫面，且不渲染頂部列 App Shell 或任何 CRM 資料。
  - 登入成功後導向使用者原先請求的網址（若為未知網址則導向 `/` Dashboard）。
  - 已登入狀態下若任一 API 回傳 `401`（例如 session 過期或遭撤銷），前端立即清除本地 session 並返回登入畫面。
  - 點擊使用者選單中的 `Sign out` 會結束目前 Supabase（或測試模式）session，清除本地登入狀態並返回登入畫面。
- **API 端點**：
  - 所有 CRM 資料與搜尋端點（`/api/dashboard`、`/api/organizations*`、`/api/contacts*`、`/api/deals*`、`/api/activities*`、`/api/search`）皆須通過驗證，未帶入或帶入無效／過期 token 時一律回傳 `401 Unauthorized`。
  - 公開啟動端點僅限：
    - `GET /api/health` → `{ "status": "ok" }`（供 Render 健康檢查與測試啟動就緒偵測使用）。
    - `GET /api/auth/config` → `{ "mode": "supabase" | "test", "supabase_url": string | null, "supabase_publishable_key": string | null }`（提供瀏覽器初始化登入所需的公開設定，無須在建置前端時寫死環境變數）。

## 使用者身分、顯示名稱與姓名縮寫

- **顯示名稱解析順序**（取自驗證後的 token 宣告）：
  1. `user_metadata.display_name`（非空白字串）
  2. `user_metadata.full_name`（非空白字串）
  3. `user_metadata.name`（非空白字串）
  4. `email`
- **頂部選單使用者縮寫**（依相同顯示來源產生 1–2 碼大寫英數縮寫）：
  - 多字顯示名稱：取首字與末字的首字母大寫（例如 `Alex Chen` → `AC`）。
  - 單字顯示名稱：取前 2 碼大寫（僅 1 碼時取 1 碼）。
  - 無顯示名稱而退回 Email 時：取 `@` 前的名稱片段，若以 `.`、`_` 或 `-` 分隔則取首尾段首字母（例如 `alex.chen@example.com` → `AC`），否則取前 2 碼大寫（例如 `alex@example.com` → `AL`）。

## 紀錄歸屬規則（Attribution）

- 四張核心資料表（`organizations`、`contacts`、`deals`、`activities`）皆包含：
  - `created_by`：`String(255)`，Not null — 新增該筆紀錄的使用者顯示標籤。
  - `updated_by`：`String(255)`，Not null — 最後修改該筆紀錄的使用者顯示標籤。
- **寫入規則**：
  - 建立紀錄時，後端將 `created_by` 與 `updated_by` 皆設為目前驗證使用者的顯示標籤。
  - 修改紀錄時（包含 `PUT`、`PATCH /api/deals/{id}/move` 與勾選／取消勾選活動跟進事項），後端更新 `updated_by` 為目前驗證使用者的顯示標籤，且**絕不改動 `created_by`**。
  - 交易變更階段所自動產生的 `stage_change` 活動，其 `created_by` 與 `updated_by` 皆設為執行該次階段移動的驗證使用者。
  - 刪除 organization 或 contact 所引發的被動解除關聯（例如將關聯紀錄的 `organization_id` 或 `contact_id` 設為 `NULL`），不覆寫那些關聯紀錄原本的 `updated_by`。
  - 請求內容若夾帶 `created_by` 或 `updated_by` 欄位，一律忽略。
- **範例資料**：啟動自動載入與 `npm run seed` 產生的預先載入紀錄與活動，`created_by` 與 `updated_by` 一律寫入 `Sample data`。
- **畫面呈現範圍**：
  - **Organization、Contact 與 Deal 詳細頁**：於詳細資訊卡片顯示 `Added by`（`created_by`）與 `Last updated by`（`updated_by`）。
  - **活動時間軸（Contact 與 Deal 詳細頁）**：每筆活動項目皆顯示新增者（`created_by`）。
  - **列表表格（`Organizations`、`Contacts`、`Deals`）、`Pipeline` 卡片與 `Dashboard`**：維持精簡版面，不增加歸屬欄位。

## 登入畫面（Sign-in Screen）

遵循 [品牌指南](../../.agents/skills/brand/SKILL.md) 與 [App Shell、品牌與視覺設計](shell-and-brand.md)：

- **版面與表面**：全頁使用目前色彩模式的頁面背景（淺色 `#F0F4F5`、深色 `#04232E`），中央置中單一圓角表面卡片（淺色 `#FFFFFF`、深色 `#000000`，圓角 16–20px，**無外框線或單側邊框**，不使用漸層）。頁面在首次繪製前即套用使用者儲存或 `System` 裝置外觀對應的主題。
- **品牌識別**：卡片上方呈現 **Accountable** 字標（`Instrument Sans` 粗體搭配 Sea Green 標誌）與 `Instrument Serif` 斜體標語 *Calm daily sales ledger*。
- **表單與文案**（簡明商業英文，無驚嘆號）：
  - `Email` 與 `Password` 輸入欄位（採用該模式 `--control-bg` 內部表面，無外框線）。
  - Sea Green 主操作按鈕 `Sign in`（搭配 Midnight／深色墨字；提交期間停用並顯示 `Signing in...`）。
  - 驗證失敗或無法連線時於表單內顯示 Raspberry 淡底錯誤訊息（例如 `Invalid email or password.`），不重整頁面亦不清空已輸入的 Email。
  - 不顯示註冊連結、第三方登入按鈕、Magic Link 或重設密碼連結。

## 測試與離線驗證模式（Tests & `ui-check`）

- 單元測試（`pytest`、`vitest`）、Playwright 端對端測試與 `ui-check` 在任何情況下皆**不需要真實密碼、不連線至 Supabase，且 CI 不需要任何機密設定**（即使本機 `.env` 填有真實 Supabase 設定亦同）。
- **明確啟用的測試驗證模式**：
  - 僅在伺服器明確設定測試環境變數（例如 `ACCOUNTABLE_TEST_AUTH=1`）時啟用；預設與正式部署（Render）環境一律關閉，絕不因缺少 `.env` 而自動降級為免驗證或測試模式。
  - 測試驗證模式下，`GET /api/auth/config` 回傳 `mode: "test"`，且額外啟用測試專用端點 `POST /api/auth/test-login`（正式模式回傳 `404`），接受測試 Email（與選填顯示名稱）並核發本機簽章 token；所有受保護 `/api/*` 路由仍執行相同的 Bearer token 驗證與使用者解析流程，完整覆蓋未登入 `401`、登入畫面、紀錄歸屬與登出行為。
