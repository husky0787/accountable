# Contacts

本文件屬於 [Accountable 產品規格書](../spec.md) 的一部分。共用資料表、驗證與 API 慣例請見 [架構、指令與共用規則](architecture.md)。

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
| `created_at` | DateTime | Not null | |
| `updated_at` | DateTime | Not null | |

Lead 就是 `status` 為 `lead` 的 contact；系統沒有另外獨立的 Leads 清單。

## 商業規則

- **刪除前先確認**：其關聯的 deals 會保留但不再指定主要聯絡人；僅關聯到該 contact 的 activities 會被刪除，同時也關聯到某筆 deal 的 activities 則會保留在該 deal 下；確認對話框會顯示這兩項筆數。
- **驗證規則**：名稱不得為空白；連結到不存在的 organization 時回傳 `404`。

## API

- `GET /api/contacts`：另接受 `status` 篩選；搜尋範圍涵蓋 name、email、phone、job title 與 organization name。每筆 contact 附帶 `activities_count` 與 `sole_activities_count`（僅關聯到該 contact 的活動數）。
- `POST /api/contacts`
- `GET /api/contacts/{id}`：附帶其 organization、deals 與活動時間軸（由新到舊）。
- `PUT /api/contacts/{id}`
- `DELETE /api/contacts/{id}`：回傳 `unlinked_deals`、`deleted_activities` 與 `unlinked_activities`。

## 畫面

- **Contacts（`/contacts`）**：
  - 搜尋框旁設有狀態篩選膠囊（`All`、`Lead`、`Qualified`、`Customer`）。
  - 表格欄位：Name（連結至詳細頁）、Status 徽章、Job title、Organization（連結至該公司）、Email、Phone、列操作按鈕。
- **詳細頁（`/contacts/:id`）**：顯示聯絡人詳情與所屬 organization、關聯的 deals、活動記錄表單與時間軸，以及 Edit 與 Delete 操作。
