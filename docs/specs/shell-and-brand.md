# App Shell、品牌與視覺設計

本文件屬於 [Accountable 產品規格書](../spec.md) 的一部分。關於未登入時的登入畫面與使用者身分規則請見 [登入驗證、使用者與紀錄歸屬](auth.md)，關於頂部列即時搜尋請見 [全域搜尋](search.md)。

## 共用畫面規範

前端僅與後端的 JSON API 溝通（於登入後附加 Bearer token）。未登入時不顯示 App Shell，所有網址一律顯示登入畫面。每張資料表格皆具備在瀏覽器端即時篩選列資料的搜尋框、點擊即可排序的欄位標題、新增紀錄按鈕，以及每列的 Edit 與 Delete 操作。新增與編輯皆在對話框（dialog）中完成。任何失敗的操作都會在頁面上顯示錯誤訊息，且不會遺失畫面上既有內容。所有畫面（含登入畫面）、圖表、提示框（tooltips）、下拉選單、對話框、訊息與空狀態皆跟隨目前的色彩模式。

## App Shell

僅在已登入狀態下顯示：

- 浮動於頁面背景上的圓角表面頂部列（淺色模式 `#FFFFFF`，深色模式 `#000000`，無外框線或單側邊框），包含：
  - **左側**：**Accountable** 字標（`Instrument Sans` 粗體搭配 Sea Green 標誌）與 `Instrument Serif` 斜體標語 *Calm daily sales ledger*（在較窄的筆電視窗寬度下可適度隱藏標語，讓頂部列維持單列且留白寬裕）。
  - **中央**：置於該模式軌道表面（淺色模式 `#F0F4F5`，深色模式為深色軌道）上的膠囊式導覽列，並以表面膠囊標示目前所在的分區：`Dashboard`、`Organizations`、`Contacts`、`Deals`、`Pipeline`。
  - **右側**：
    1. **全域搜尋框**（詳見 [全域搜尋](search.md)）：輸入時展開依 `Organizations`、`Contacts`、`Deals` 分組的即時下拉清單，選取即導向詳細頁。
    2. Sea Green 色的 `+ New deal` 按鈕：可從任一頁面開啟新增交易對話框，儲存後會刷新當前畫面。
    3. **使用者縮寫按鈕與選單**：圓形或膠囊形按鈕，顯示目前登入使用者的 1–2 碼大寫縮寫（依顯示名稱或 Email 產生，詳見 [登入驗證、使用者與紀錄歸屬](auth.md)），並附無障礙標籤顯示完整名稱或 Email。點擊後於下方展開浮動圓角選單面板（淺色 `#FFFFFF`、深色 `#000000`，**無外框線或單側邊框**，以柔和陰影與背景區隔），包含：
       - 使用者身分摘要（顯示名稱，以及不同時一併呈現的次要 Email）。
       - **Theme** 切換控制項：`Light`、`Dark`、`System` 三選一（以無框線軌道與實心作用中膠囊呈現目前選擇）。
       - `Sign out` 按鈕（結束 session 並返回登入畫面）。
       - 按 `Escape` 或點擊外部區域即關閉選單。
- 原本獨立置於頂部列的 `Dark`／`Light` 主題切換按鈕已移入使用者選單中。
- 已登入狀態下，未知網址一律導向 Dashboard（未登入時一律顯示登入畫面）。

## 品牌與視覺設計

遵循 [品牌指南](../../.agents/skills/brand/SKILL.md)（優先級高於一般設計指引）。核定視覺方向為 **Editorial Calm with Tapered Funnel Diagram**——參見 [mockup-4-editorial-funnel.html](../mockups/mockup-4-editorial-funnel.html) 與 [mockup-4-editorial-funnel.png](../mockups/mockup-4-editorial-funnel.png)。

### 字體（隨應用程式本地打包）
- **標題與內文**：`Instrument Sans`（400、500、600、700）。
- **點綴字體（標語、空狀態文案）**：`Instrument Serif` 斜體。
- **數字、金額與識別碼**：`JetBrains Mono` 搭配等寬數字（tabular figures），確保表格、KPI 與 Pipeline 總額對齊。

### 色彩與模式

所有色彩皆集中定義為 `frontend/src/theme.css` 的中心 Token，統一重用於 CSS、SVG 圖表、Recharts 圖表、徽章（badges）、對話框、搜尋下拉清單、使用者選單、登入畫面與訊息，不允許零散的顏色覆寫。

#### 主題偏好（`Light`、`Dark`、`System`）
- 支援三種主題偏好：`Light`、`Dark` 與 `System`。
- **預設為 `System`**（未儲存偏好、儲存值無效或無法存取 `localStorage` 時），透過 `prefers-color-scheme` 自動跟隨裝置外觀設定，並在使用者變更裝置系統外觀時即時切換。
- 使用者於選單中所選的偏好儲存在瀏覽器 `localStorage`（key `accountable-theme`，值為 `light`、`dark` 或 `system`），於頁面載入或重新整理時在首次繪製前同步套用（不閃爍錯誤模式，包含登入畫面亦同），且不受登出或 `npm run seed` 影響。

#### 淺色模式
符合核定的淺色模式外觀：
- **頁面背景**：`#F0F4F5`。
- **面板與卡片**：`#FFFFFF`，圓角（12–20px），**無外框線或邊框**；層次區隔來自背景對比與留白（內部柔和表面使用 `#F7FAFB`，輸入與選單軌道使用 `#F0F4F5`）。
- **Pipeline 欄位**：`#E7EEF0`。
- **文字墨色（Ink）**：Midnight `#073B4C`，搭配較柔和的次要標籤變體。
- **強調色（Accents）**：
  - **Sea Green** `#06D6A0`：主要操作（填色上使用 Midnight 文字；白底小字則使用加深後的綠色）。
  - **Marigold** `#FFC145`：次要操作（填色上使用 Midnight 文字；白底小字則使用加深後的金色）。
  - **Coral** `#F78C6B`：第三強調色（填色上使用 Midnight 文字；白底小字則使用加深後的珊瑚色）。
  - **Cerulean** `#118AB2`：資訊提示（填色上使用白色文字）。
  - **Raspberry** `#EF476F`：逾期交易、逾期跟進事項、表單／驗證錯誤與刪除確認（填色上使用白色文字）。
- **Won 階段**：Midnight `#073B4C` 填色搭配白色文字。

#### 深色模式
遵循 [品牌指南](../../.agents/skills/brand/SKILL.md) 的深色模式 Token：
- **頁面背景**：`#04232E`。
- **面板與卡片**：`#000000`，圓角（12–20px），**無外框線或邊框**；層次區隔來自 `#04232E` 背景、留白，以及巢狀列、輸入框、下拉選單、對話框與圖表提示框各自明確的深色內部表面。
- **Pipeline 欄位**：深色調欄位，與 `#04232E` 背景及 `#000000` 交易卡片皆有清楚區隔。
- **文字墨色（Ink）**：Sea Mist `#CDD8DB`，搭配深色模式專用的次要與淡化文字變體。
- **對比度**：深色模式下一般文字對其背景需符合 WCAG AA（`>= 4.5:1`），深色表面上的小字與淡底徽章採用調亮的強調色 Token，並遵守填色文字規則（Sea Green、Marigold 與 Coral 填色上用深色墨字；Cerulean 與 Raspberry 填色上用白色文字，或於必要時採用高對比深色填色以確保可讀性）。
- **Won 階段**：Sales funnel 區段、`Won` 徽章與 Pipeline `Won` 欄位標題膠囊皆採用 Sea Mist `#CDD8DB` 填色搭配深色墨字（`#04232E`），確保在 `#000000` 與深色欄位上清晰可讀。
- **圖表、選單、對話框與訊息**：圖表（格線、座標軸刻度、點外框、圖例與提示框）、搜尋下拉清單、使用者選單、登入畫面、彈窗（modals）、錯誤橫幅、表單錯誤、空狀態與原生控制項（`color-scheme`）皆遵循目前解析後的色彩模式 Token。
- **圖表序列色順序**（淺色與深色模式皆同）：Sea Green、Marigold、Coral、Cerulean、Raspberry。

### 設計規則
- 面板、卡片、下拉選單與登入卡片皆不得使用外框線或單側邊框，頁面頂部不得出現橫向分隔線。
- 不使用漸層填色（gradient fills）。
- 簡明商業英文（Plain business English）：簡短標籤、無術語、不使用驚嘆號。
- 所有金額一律以美元加 `$` 顯示，例如 `$24,500`。
- 未儲存主題偏好時預設為 `System`（跟隨裝置 `prefers-color-scheme` 設定）；使用者的選擇（`Light`、`Dark` 或 `System`）僅保存在瀏覽器 `localStorage`。
