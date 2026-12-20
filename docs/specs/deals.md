# Deals & Pipeline

本文件屬於 [Accountable 產品規格書](../spec.md) 的一部分。共用資料表、驗證與 API 慣例請見 [架構、指令與共用規則](architecture.md)，歸屬欄位與驗證規則請見 [登入驗證、使用者與紀錄歸屬](auth.md)，自動階段變更紀錄請見 [Activities & Timelines](activities.md)。

## 資料模型（`deals`）

| 欄位 | 型別 | 約束 | 說明 |
|---|---|---|---|
| `id` | Integer | PK, auto-increment | |
| `name` | String(250) | Not null | 交易名稱 |
| `organization_id` | Integer | FK → `organizations.id`, nullable, `ON DELETE SET NULL` | |
| `contact_id` | Integer | FK → `contacts.id`, nullable, `ON DELETE SET NULL` | 主要聯絡人 |
| `stage` | String(30) | Not null, default `New` | `New`、`Qualified`、`Proposal`、`Negotiation`、`Won` 或 `Lost` |
| `value` | Float | Not null, default `0`, `≥ 0` | 美元金額 |
| `probability` | Integer | Not null, `0`–`100` | 成交機率（百分比） |
| `close_date` | Date | Nullable | 預計結案日，或進入 `Won`／`Lost` 後的實際結案日 |
| `position` | Integer | Not null, default `0` | 所屬階段欄位內的排序位置（從 0 起算） |
| `created_by` | String(255) | Not null | 新增者顯示標籤（範例資料為 `Sample data`） |
| `updated_by` | String(255) | Not null | 最後修改者顯示標籤（範例資料為 `Sample data`） |
| `created_at` | DateTime | Not null | |
| `updated_at` | DateTime | Not null | |

## 商業規則

1. **階段預設機率**
   - 各階段的預設成交機率為：`New` 10%、`Qualified` 25%、`Proposal` 50%、`Negotiation` 75%、`Won` 100%、`Lost` 0%。
   - 新增交易若未指定機率，將套用該階段的預設機率。
   - 交易變更階段時（無論從編輯表單、詳細頁或 Pipeline 拖曳），會自動套用新階段的預設機率。編輯表單在選取階段的當下就會預填新階段的預設機率；若同一次儲存中也一併指定了機率，則保留該指定值。
   - 未變更階段而手動設定的機率會被保留，直到下一次變更階段為止。
2. **交易結案**：當交易移至 `Won` 或 `Lost`，且其結案日為空或在未來時，結案日會自動改為今天。原本就在過去的結案日會被保留，同一次儲存中另外指定的結案日也會被保留。編輯表單在選取 `Won` 或 `Lost` 時亦套用相同規則。
3. **自動階段變更紀錄**：每當交易從一個階段移到另一個階段，後端會在同一筆交易（transaction）中自動新增一筆 `stage_change` 活動，其 `created_by` 與 `updated_by` 皆記錄執行該次移動的驗證使用者——詳見 [Activities & Timelines](activities.md)。
4. **Open pipeline 與預期營收**
   - **Open deals（進行中交易）** 指處於 `New`、`Qualified`、`Proposal` 或 `Negotiation` 階段的交易。
   - 單筆交易的 **預期營收（expected revenue）** 為 `value × probability / 100`。
   - **Open pipeline** 為所有進行中交易的總金額；**expected revenue** 為所有進行中交易的預期營收總和。
5. **逾期交易（Late deals）**：交易仍處於進行中（open）且其結案日早於今天時，視為 **overdue**。逾期交易在 Deals 表格、詳細頁與 Pipeline 卡片上皆顯示 Raspberry 色的 `Overdue` 徽章。
6. **Pipeline 排序**：新增交易會排在該階段欄位的最尾端。將卡片拖曳到同欄位或跨欄位的特定位置時，會儲存該精確位置並重新編排兩個欄位的序號。從表單變更交易階段時，會將其移至新階段欄位的最尾端。刪除交易時會補齊該欄位的序號空缺。
7. **刪除前先確認**：僅關聯到該 deal 的 activities 會被刪除，同時也關聯到某筆 contact 的 activities 則會保留在該 contact 下（解除關聯時不覆寫該活動的 `updated_by`）；確認對話框會顯示這兩項筆數。
8. **驗證規則**：名稱不得為空白；交易金額不得為負數；機率必須為 `0` 到 `100` 的整數且表單中不可留空；連結到不存在的 organization 或 contact 時回傳 `404`。
9. **紀錄歸屬**：新增交易時由後端依驗證後的 token 設定 `created_by` 與 `updated_by`；透過 `PUT /api/deals/{id}` 或 `PATCH /api/deals/{id}/move` 修改或移動交易時，僅更新 `updated_by`，絕不採信請求中傳入的歸屬欄位。

## API

所有端點皆須通過驗證（未登入回傳 `401`），回應皆包含 `created_by` 與 `updated_by`：

- `GET /api/deals`：另接受 `stage` 篩選；搜尋範圍涵蓋 deal name、organization name、contact name 與 stage（不分大小寫，SQLite 與 Postgres 行為一致）。每筆 deal 附帶 `organization_name`、`contact_name`、`expected_revenue`、`is_overdue`、`position`、`activities_count` 與 `sole_activities_count`。預設依 `position` 排序。
- `POST /api/deals`：將交易置於該階段最尾端，若未提供機率則套用階段預設機率。
- `GET /api/deals/{id}`：附帶其 organization、主要聯絡人與時間軸（由新到舊）。
- `PUT /api/deals/{id}`：更新送出的欄位，並套用上述階段變更、結案、機率與 `updated_by` 規則。
- `PATCH /api/deals/{id}/move`：請求內容 `{ stage, position }`；執行同欄或跨欄重新排序並更新 `updated_by`，若階段改變則套用階段變更、結案與機率規則。
- `DELETE /api/deals/{id}`：回傳 `deleted_activities` 與 `unlinked_activities`。

## 畫面

- **Deals（`/deals`）**：
  - 既有表格搜尋框維持原狀。
  - 表格欄位：Deal（連結至詳細頁）、Organization、Main contact、Stage 徽章、Value（`$`）、Probability（`%`）、Close date（逾期時附 `Overdue` 徽章）、列操作按鈕（維持精簡，不顯示歸屬欄位）。
  - 對話框欄位：Deal name、Organization、Main contact、Stage、Value（`$` USD）、Probability（%）、Expected close date。
- **詳細頁（`/deals/:id`）**：顯示標題與階段／逾期徽章、Edit 與 Delete 按鈕、**Deal summary**（含快速階段下拉選單、快速金額／機率更新表單，以及含 `Added by` 與 `Last updated by` 的交易詳細欄位）、活動記錄表單與時間軸（每筆活動顯示新增者，包含自動產生的 `Moved from X to Y` 紀錄）。
- **Pipeline（`/pipeline`）**：
  - 頁首附帶看板的 **Open pipeline** 與 **Expected revenue** 摘要標籤（summary chips）。
  - 六個欄位（淺色模式 `#E7EEF0`，深色模式為深色調欄位）：`New`、`Qualified`、`Proposal`、`Negotiation`、`Won`、`Lost`。每個欄首含實心階段膠囊、交易筆數、該欄總金額與預期營收，以及可預設該階段開啟新增交易對話框的 `+` 按鈕；空白欄位顯示 *Drop a deal here*。
  - 表面卡片（淺色模式 `#FFFFFF`，深色模式 `#000000`）維持精簡（不顯示歸屬欄位），呈現交易名稱（連結至詳細頁）、所屬公司、金額、機率（或 `Won`）與結案日，逾期時附上 `Overdue` 徽章。
  - 將卡片拖曳至其他欄位，或在同欄位內上下移動至任意位置（包含最後一張卡片之後），看板順序與欄位統計數值會在儲存完成前即刻樂觀更新；若儲存失敗，會將卡片還原回原本位置並顯示錯誤訊息。
