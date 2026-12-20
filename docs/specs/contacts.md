# Contacts

本文件屬於 [Accountable 產品規格書](../spec.md) 的一部分。共用資料表、驗證與 API 慣例請見 [架構、指令與共用規則](architecture.md)，歸屬欄位與驗證規則請見 [登入驗證、使用者與紀錄歸屬](auth.md)。

## 資料模型（`contacts`）

| 欄位 | 型別 | 約束 | 說明 |
|---|---|---|---|
| `id` | Integer | PK, auto-increment | |
| `name` | String(200) | Not null | 姓名 |
| `email` | String(255) | Nullable | |
| `phone` | String(50) | Nullable | |
| `job_title` | String(150) | Nullable | |
| `organization_id` | Integer | FK → `organizations.id`, nullable, `ON DELETE SET NULL` | 所屬公司 |
| `status` | String(20) | Not null, default `lead` | `lead`、`qualified` 或 `customer` |
| `created_by` | String(255) | Not null | 新增者顯示標籤（範例資料為 `Sample data`） |
| `updated_by` | String(255) | Not null | 最後修改者顯示標籤（範例資料為 `Sample data`） |
| `created_at` | DateTime | Not null | |
| `updated_at` | DateTime | Not null | |

Lead 就是 `status` 為 `lead` 的 contact；系統沒有另外獨立的 Leads 清單。

## 商業規則

- **刪除前先確認**：其關聯的 deals 會保留但不再指定主要聯絡人；僅關聯到該 contact 的 activities 會被刪除，同時也關聯到某筆 deal 的 activities 則會保留在該 deal 下（解除關聯時不覆寫關聯紀錄的 `updated_by`）；確認對話框會顯示這兩項筆數。
- **驗證規則**：名稱不得為空白；連結到不存在的 organization 時回傳 `404`。
- **紀錄歸屬**：新增時由後端依驗證後的 token 設定 `created_by` 與 `updated_by`；更新時僅更新 `updated_by`，絕不採信請求中傳入的歸屬欄位。

## API

所有端點皆須通過驗證（未登入回傳 `401`），回應皆包含 `created_by` 與 `updated_by`：

- `GET /api/contacts`：另接受 `status` 篩選；搜尋範圍涵蓋 name、email、phone、job title 與 organization name（不分大小寫，SQLite 與 Postgres 行為一致）。每筆 contact 附帶 `activities_count` 與 `sole_activities_count`（僅關聯到該 contact 的活動數）。
- `POST /api/contacts`
- `GET /api/contacts/{id}`：附帶其 organization、deals 與活動時間軸（由新到舊）。
- `PUT /api/contacts/{id}`
- `DELETE /api/contacts/{id}`：回傳 `unlinked_deals`、`deleted_activities` 與 `unlinked_activities`。

## 畫面

- **Contacts（`/contacts`）**：
  - 既有表格搜尋框維持原狀，旁設有狀態篩選膠囊（`All`、`Lead`、`Qualified`、`Customer`）。
  - 表格欄位：Name（連結至詳細頁）、Status 徽章、Job title、Organization（連結至該公司）、Email、Phone、列操作按鈕（維持精簡，不顯示歸屬欄位）。
- **詳細頁（`/contacts/:id`）**：顯示聯絡人詳情（含 `Added by` 與 `Last updated by`）與所屬 organization、關聯的 deals、活動記錄表單與時間軸（每筆活動顯示新增者），以及 Edit 與 Delete 操作。
