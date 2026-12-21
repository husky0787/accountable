# Activities & Timelines

本文件屬於 [Accountable 產品規格書](../spec.md) 的一部分。共用資料表、驗證與 API 慣例請見 [架構、指令與共用規則](architecture.md)，歸屬欄位與驗證規則請見 [登入驗證、使用者與紀錄歸屬](auth.md)。

## 資料模型（`activities`）

| 欄位 | 型別 | 約束 | 說明 |
|---|---|---|---|
| `id` | Integer | PK, auto-increment | |
| `type` | String(30) | Not null | `note`、`call`、`email`（使用者手動記錄）或 `stage_change`（系統自動產生） |
| `description` | Text | Not null | 活動內容，或 `Moved from X to Y` |
| `occurred_at` | DateTime | Not null | 發生時間（UTC）；預設為當下時間 |
| `contact_id` | Integer | FK → `contacts.id`, nullable | 關聯的聯絡人 |
| `deal_id` | Integer | FK → `deals.id`, nullable | 關聯的交易 |
| `follow_up_date` | Date | Nullable | 選填的跟進到期日 |
| `follow_up_done` | Boolean | Not null, default `false` | 跟進事項是否已完成 |
| `created_by` | String(255) | Not null | 新增者顯示標籤（範例資料為 `Sample data`） |
| `updated_by` | String(255) | Not null | 最後修改者顯示標籤（範例資料為 `Sample data`） |
| `created_at` | DateTime | Not null | |
| `updated_at` | DateTime | Not null | |

每筆活動至少關聯到一筆 contact、一筆 deal，或兩者兼具。

## 商業規則

1. **自動階段變更紀錄**
   - 每當交易從一個階段移至另一個階段，後端會在同一筆交易（transaction）中新增一筆活動：類型為 `stage_change`，關聯至該 deal 以及該 deal 的主要聯絡人（若有），內容為 `Moved from {old stage} to {new stage}`，發生時間為當下，`created_by` 與 `updated_by` 皆設為執行該次階段移動的驗證使用者。
   - 該筆紀錄會顯示於交易的時間軸、聯絡人的時間軸，以及 Dashboard 的 Recent activity。
   - 階段變更紀錄無法編輯（API 回傳 `400`），但可以刪除。
2. **手動記錄的活動**：使用者可新增、編輯與刪除 notes、calls 與 emails，每筆關聯至 contact 或 deal，並可選擇設定跟進日期。活動不得以 `stage_change` 類型建立或編輯，也不得同時未關聯任何 contact 與 deal（回傳 `422`）。送入的含時區時間會自動轉換為 UTC。
3. **跟進事項（Follow-ups）**
   - 設有跟進日期且尚未完成的活動，會在 Dashboard 顯示為待辦跟進任務，直到標記完成為止。
   - 每筆跟進事項依日期區分為 **overdue**（早於今天）、**due soon**（今天至兩天後）或 **upcoming**（更晚）。
   - 跟進事項可從 Dashboard 或所屬紀錄的時間軸勾選標記為完成，並可在時間軸上取消勾選恢復為未完成。
4. **紀錄歸屬**：新增手動活動時由後端依驗證後的 token 設定 `created_by` 與 `updated_by`；編輯活動或切換跟進事項完成狀態時僅更新 `updated_by`，絕不改動 `created_by`，且忽略請求中傳入的歸屬欄位。範例資料活動的 `created_by` 與 `updated_by` 皆為 `Sample data`。
5. **刪除前先確認**：確認後直接移除該筆活動。
6. **驗證規則**：連結到不存在的 contact 或 deal 時回傳 `404`。

## API

所有端點皆須通過驗證（未登入回傳 `401`），回應皆包含 `created_by` 與 `updated_by`：

- `POST /api/activities`
- `PUT /api/activities/{id}`：同時用於標記跟進事項完成／未完成，並更新 `updated_by`。
- `DELETE /api/activities/{id}`

## 畫面

- **時間軸（Timeline，位於 contact 與 deal 詳細頁）**：
  - 記錄表單：Type（Note、Call、Email）、Follow-up date 與 Activity details，搭配 `+ Log activity` 按鈕。
  - 紀錄依時間由新到舊排列，每筆顯示類型徽章、時間、新增者（`created_by`，範例資料顯示 `Sample data`）、指向另一筆關聯紀錄的連結、跟進日期，以及逾期時的 `Overdue` 徽章。具跟進日期的項目附有核取方塊可切換完成與未完成，完成後顯示 `Done`。手動記錄的活動可編輯（內容與跟進日期）及刪除；階段變更紀錄僅可刪除。
