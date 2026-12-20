# Organizations

本文件屬於 [Accountable 產品規格書](../spec.md) 的一部分。共用資料表、驗證與 API 慣例請見 [架構、指令與共用規則](architecture.md)。

## 資料模型（`organizations`）

| 欄位 | 型別 | 約束 | 說明 |
|---|---|---|---|
| `id` | Integer | PK, auto-increment | |
| `name` | String(200) | Not null | 公司名稱 |
| `website` | String(500) | Nullable | 必須為具主機名稱的 `http://` 或 `https://` URL |
| `industry` | String(120) | Nullable | 例如 Logistics、Healthcare、Retail |
| `notes` | Text | Nullable | 自由填寫的備註 |
| `created_at` | DateTime | Not null | |
| `updated_at` | DateTime | Not null | |

一筆 organization 可關聯多筆 contacts 與多筆 deals。

## 商業規則

- **刪除前先確認**：其關聯的 contacts 與 deals 都會保留，但會解除與該 organization 的關聯；確認對話框會顯示兩者的筆數。
- **驗證規則**：名稱不得為空白；公司網站必須為 `http://` 或 `https://` URL（前端也只將此類 URL 渲染為超連結）。

## API

- `GET /api/organizations`：附帶關聯的 contact 與 deal 筆數；搜尋範圍涵蓋 name、industry、website 與 notes。
- `POST /api/organizations`
- `GET /api/organizations/{id}`：附帶其關聯的 contacts 與 deals。
- `PUT /api/organizations/{id}`
- `DELETE /api/organizations/{id}`：回傳 `unlinked_contacts` 與 `unlinked_deals`。

## 畫面

- **Organizations（`/organizations`）**：
  - 表格欄位：Name（連結至詳細頁）、Industry、Website（僅在屬於安全 `http(s)` URL 時顯示為連結）、Contacts count、Deals count、列操作按鈕。搜尋範圍涵蓋 name、industry、website 與 notes。
- **詳細頁（`/organizations/:id`）**：顯示公司詳情、關聯的 contacts 與 deals（含階段徽章與逾期徽章），以及 Edit 與 Delete 操作。
