# 全域搜尋

本文件屬於 [Accountable 產品規格書](../spec.md) 的一部分。關於頂部列整體配置與視覺 Token 請見 [App Shell、品牌與視覺設計](shell-and-brand.md)，關於 API 登入保護請見 [登入驗證、使用者與紀錄歸屬](auth.md)。

## 商業與比對規則

- **搜尋範圍**：僅比對紀錄的 **名稱（`name`）**，涵蓋三種實體：`organizations`、`contacts` 與 `deals`（不搜尋 activities、備註、Email、電話或其他欄位）。
- **不分大小寫且跨資料庫一致**：比對關鍵字（去除前後空白後）不分大小寫，在 SQLite（測試環境）與 Postgres（Supabase 正式環境）上呈現一致的子字串比對結果，並跳脫 SQL 萬用字元（`%` 與 `_`），確保輸入特殊符號時僅作字面比對。
- **空白查詢**：空白或僅含空白字元的查詢不視為錯誤，回傳三組空陣列。
- **分組與筆數上限**：結果依類型分為 `organizations`、`contacts` 與 `deals` 三組；每組依 `name` 不分大小寫由 A 到 Z 排序（同名稱時依 `id` 升冪），每組最多回傳 5 筆。
- **不影響各列表頁搜尋**：`Organizations`、`Contacts` 與 `Deals` 頁面各自原有的資料表格即時篩選搜尋框維持原狀與既有搜尋欄位範圍。

## API

- `GET /api/search`（須通過驗證，未登入回傳 `401`）：
  - 查詢參數：`q`（搜尋關鍵字字串）。
  - 回傳 JSON：
    - `organizations`：`[{ id, name, industry }]`
    - `contacts`：`[{ id, name, organization_name, status }]`
    - `deals`：`[{ id, name, organization_name, stage, value }]`

## 畫面（頂部列即時搜尋）

遵循 [品牌指南](../../.agents/skills/brand/SKILL.md) 與 [App Shell、品牌與視覺設計](shell-and-brand.md)：

- **搜尋輸入框**：位於頂部列右側操作區（緊鄰 `+ New deal` 左側），採用該模式的柔和控制項表面（`--control-bg`、圓角、無外框線）、搜尋圖示、佔位文字 `Search...` 與無障礙標籤 `Search records`；輸入非空白文字時顯示清除按鈕。
- **即時下拉清單**：
  - 輸入文字時向 `GET /api/search?q=...` 查詢（短暫防抖並取消過期請求，確保結果始終對應最新輸入），隨即於輸入框下方展開浮動圓角面板（淺色 `#FFFFFF`、深色 `#000000`，無外框線或單側邊框，以柔和陰影與背景區隔）。
  - 結果依固定順序分為 `Organizations`、`Contacts`、`Deals` 三個群組標題，**隱藏無相符項目的空群組**。
  - 每筆結果顯示紀錄名稱與精簡輔助資訊（organization 的 industry、contact 的所屬公司或狀態徽章、deal 的所屬公司、階段徽章或 `$` 金額，數字與金額使用 `JetBrains Mono`）。
  - 點擊（或以鍵盤上下鍵移動後按 `Enter`）任一結果會直接導向該紀錄詳細頁（`/organizations/:id`、`/contacts/:id` 或 `/deals/:id`），同時關閉下拉清單並清空搜尋框。
  - 查無任何結果時顯示簡明商業英文空狀態 *No matching records*（`Instrument Serif` 斜體或柔和次要墨色）。
  - 按 `Escape` 或點擊外部區域即關閉下拉清單。
