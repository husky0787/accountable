# Dashboard

本文件屬於 [Accountable 產品規格書](../spec.md) 的一部分。關於驗證保護請見 [登入驗證、使用者與紀錄歸屬](auth.md)，關於 Open pipeline 與預期營收規則請見 [Deals & Pipeline](deals.md)，關於跟進事項到期狀態規則請見 [Activities & Timelines](activities.md)。

## API

- **Dashboard**：`GET /api/dashboard`（須通過驗證，未登入回傳 `401`）回傳以下欄位：
  - `kpis`：`open_pipeline_value`、`open_expected_revenue`、`open_deals_count`、`won_deals_count`、`won_revenue_total`、`won_this_month_revenue`、`won_this_month_count`、`average_won_value`、`overdue_deals_count`。
  - `funnel`：從 `New` 到 `Won` 每個階段一筆資料（不含 `Lost`），每筆包含 `default_probability`、`current_count`／`current_value`（目前處於該階段的交易）、`cumulative_count`／`cumulative_value`（處於該階段或更後段階段的交易）以及 `conversion_pct`（累計金額佔 `New` 到 `Won` 所有交易總金額的比例）。
  - `monthly_series`：含本月在內的最近六個曆月。每筆交易歸入其結案日（`close_date`）所屬月份（若無結案日，則歸入建立日期所屬月份）：`won_revenue` 與 `won_count` 代表已成交交易、`lost_count` 代表流失交易、`open_count` 代表進行中交易，而 `expected_revenue` = 已成交金額加上進行中交易的預期營收。
  - `recent_activities`：最新 12 筆活動（由新到舊），附帶關聯的 contact 與 deal 名稱，以及 `created_by`、`updated_by`。
  - `follow_ups`：尚未完成的跟進事項（依到期日由早到晚排序），每筆附帶 `due_status`（`overdue`、`due_soon` 或 `upcoming`），以及 `created_by`、`updated_by`。

## 畫面

- **Dashboard（`/`）**（已登入後的首頁）：
  - 頁首顯示頁面標題與今日日期。
  - **主視覺區塊（Hero band，兩欄）**：
    - 左欄：四張 KPI 卡片，每張各有色塊標記與 `JetBrains Mono` 數值——`Open pipeline`（附進行中交易數與逾期筆數）、`Expected revenue`（依成交機率加權）、`Won revenue`（附本月成交金額）與 `Deals won`（累計所有成交數與平均成交金額）。
    - 右欄：**Sales funnel**，由 `New` 到 `Won` 的純色梯形漸縮漏斗圖（依序為 Sea Green、Marigold、Coral、Cerulean，以及淺色模式的 Midnight 或深色模式的 Sea Mist）。每個區段顯示累計金額與百分比；左側標籤顯示階段名稱、交易數與預設機率；右側標籤顯示目前停留在該階段的金額；底部摘要合計 open pipeline 與 won revenue。
  - **圖表列（7:5 比例）**：
    - 折線圖 **Revenue won by month**：過去六個月的已成交營收（Sea Green 實線）對照預期營收（Cerulean 虛線）。
    - 分組長條圖 **Deals won by month**：每月已成交（Sea Green）、進行中（Marigold）與流失（Coral）的交易筆數。
  - **底部列（兩欄）**：
    - **Follow-ups**：待辦跟進事項清單，顯示逾期與即將到來筆數統計。每筆顯示內容說明、連結至其 contact 與 deal，以及到期狀態徽章（逾期為 Raspberry、即將到期為 Marigold 淡色、後續待辦為 Cerulean 淡色）。勾選核取方塊即可標記完成；若無待辦事項則顯示 *All caught up*。
    - **Recent activity**：最新 7 筆 notes、calls、emails 與 stage changes，每筆顯示類型徽章、連結至其 deal 與 contact，以及發生時間。
