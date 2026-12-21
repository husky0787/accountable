# `multi-user` 分支獨立審查

依 [審查政策](REVIEW.md) 比對 `git diff main...HEAD`。本機 `main` 為 `4672232`，共同祖先為 `561a3c7`，受審版本為 `3ae366a`。

## 規格與計畫（Spec）

### Important

1. **從詳細頁搜尋另一筆交易，可能把舊交易的金額寫進新交易。** 全域搜尋切換同一類型的紀錄時，React 會沿用詳細頁，舊表單仍可操作，寫入目標卻已換成新網址的 ID。瀏覽器實測從交易 1 切到交易 10，在交易 10 的讀取完成前按下 `Update`，攔截到的 `PUT /api/deals/10` 帶有交易 1 的金額 `24000` 與機率 `10`。切換 ID 時應重設詳細頁狀態，直到畫面資料與寫入目標一致才開放操作。Organization 與 Contact 詳細頁也沿用相同的載入方式。[搜尋導覽](../frontend/src/features/search/GlobalSearch.tsx#L254) · [交易詳細頁載入](../frontend/src/features/deals/DealDetailPage.tsx#L62) · [交易寫入](../frontend/src/features/deals/DealDetailPage.tsx#L124) · [搜尋規格](specs/search.md#L31)

2. **登出可能留下共用電腦的登入狀態，也會影響其他裝置。** 前端先清除畫面，再呼叫無參數的 `signOut()` 並忽略回傳的 `error`。鎖定的 Supabase SDK 使用 `global` 範圍。網路中斷或服務回傳 5xx 時，SDK 會保留本機 session，連線恢復後重新整理即可回到原帳號。成功時，同帳號其他裝置的 refresh token 也會被撤銷。選單與 `401` 清理流程都應採用目前 session 的 `local` 範圍，並處理回傳錯誤。[登出實作](../frontend/src/features/auth/authClient.ts#L222) · [畫面狀態](../frontend/src/features/auth/AuthContext.tsx#L112) · [登入規格](specs/auth.md#L22) · [Supabase 登出行為](https://supabase.com/docs/reference/javascript/auth-signout)

3. **兩人同時移動同一筆交易，時間軸可能記錯來源階段。** 更新與拖曳都先讀取舊階段，之後才寫入交易及活動。本機 PostgreSQL 實測兩個請求都先讀到 `New`，時間軸依序寫入 `Moved from New to Proposal`、`Moved from New to Qualified`。第二次移動的實際起點已是 `Proposal`。應讓同一筆交易的階段讀取、更新與紀錄依序執行。[編輯交易](../backend/crm/deals.py#L424) · [拖曳交易](../backend/crm/deals.py#L510) · [階段活動寫入](../backend/crm/deals.py#L559) · [活動規格](specs/activities.md#L27)

4. **同一階段同時新增的兩筆交易可能取得相同的 `position`。** 新增流程用讀到的筆數決定欄尾位置，資料庫也允許重複的階段位置。本機 PostgreSQL 中，兩筆同時新增到空白 `New` 欄的交易都成功寫成 `position = 0`。要保證每張卡片有明確的欄內順序，需協調同一階段的新增與重排操作。[欄尾位置計算](../backend/crm/deals.py#L310) · [資料表定義](../backend/migrations/versions/0001_initial_schema.py#L71) · [Pipeline 排序規格](specs/deals.md#L37)

5. **舊請求晚到的 `401` 會登出剛登入的另一位使用者。** `apiRequest` 收到回應時直接呼叫目前的登出處理函式。瀏覽器實測讓 A 的交易清單請求延遲，A 登出、B 登入且正常看到清單後，再回傳 A 的模擬 `401`，B 隨即被送回登入畫面。應比對送出該請求時使用的 session 或 token，再清除對應的登入狀態。[請求處理](../frontend/src/api.ts#L265) · [清除登入狀態](../frontend/src/features/auth/AuthContext.tsx#L43) · [登入規格](specs/auth.md#L22)

6. **Supabase 驗證服務暫時中斷會讓有效的使用者被登出。** 需要讀取驗證金鑰或向使用者端點確認身分時，後端把逾時、連線失敗及上游 5xx 都轉成 `401`。前端收到後會清除 session。服務無法完成驗證時應拒絕該次請求並回傳暫時性服務錯誤，例如 `503`，讓已登入成員能在服務恢復後重試。[金鑰讀取錯誤處理](../backend/auth.py#L142) · [使用者端點錯誤處理](../backend/auth.py#L166) · [前端對 401 的處理](../frontend/src/api.ts#L270)

7. **首次讀取登入設定失敗後，登入表單無法重試。** 模擬 `GET /api/auth/config` 首次回傳 `503`，隨後恢復正常。表單接受再次提交，但 `adapterRef` 持續為空，只顯示 `Authentication service is unavailable.`，瀏覽器全程只送過一次設定請求。使用者必須重新整理並重填資料。重新提交應能再次取得設定。[初始化失敗處理](../frontend/src/features/auth/AuthContext.tsx#L86) · [登入提交](../frontend/src/features/auth/AuthContext.tsx#L102) · [登入畫面規格](specs/auth.md#L68)

8. **搜尋新關鍵字時按 `Enter` 會開啟上一組結果。** 輸入變更後，畫面顯示 `Searching...`，鍵盤處理仍可讀取上一輪的 `flatItems`。瀏覽器實測先查 `Northwind`，再改查 `Hannah` 並立即按 `Enter`，開啟的是 `Northwind Logistics`。應只允許選取目前關鍵字已載入的結果。[輸入變更](../frontend/src/features/search/GlobalSearch.tsx#L236) · [鍵盤選取](../frontend/src/features/search/GlobalSearch.tsx#L271) · [搜尋規格](specs/search.md#L28)

9. **搜尋服務錯誤會顯示成查無紀錄。** 瀏覽器收到模擬的搜尋 `503` 後顯示 `No matching records`。失敗處理將結果設為空陣列，使用者無從得知查詢尚未成功，也可能據此建立重複紀錄。應呈現查詢錯誤，成功取得空結果時才顯示空狀態。[錯誤處理](../frontend/src/features/search/GlobalSearch.tsx#L222) · [空狀態](../frontend/src/features/search/GlobalSearch.tsx#L335) · [共用錯誤顯示規格](specs/shell-and-brand.md#L7)

10. **不分大小寫搜尋會漏掉名稱中完全相同的字元。** 在 SQLite 寫入名稱 `ΟΣ`，用它的最後一字 `Σ` 搜尋，實測回傳零筆。分別對整個名稱和查詢呼叫 `lower()`，得到的字尾分別是 `ς` 與 `σ`。全域搜尋與列表 API 共用這段邏輯，需要一致的 Unicode 大小寫正規化規則。[搜尋條件](../backend/db.py#L202) · [搜尋規格](specs/search.md#L8)

11. **顯示名稱超過 255 字元的成員無法在正式資料庫新增或修改紀錄。** 後端接受不限長度的使用者顯示名稱，四種紀錄的歸屬欄位卻是 `VARCHAR(255)`。在 PostgreSQL 使用 256 字元的名稱新增 Organization，實測寫入失敗並回傳資料庫錯誤 `22001`。SQLite 不檢查這個長度。歸屬標籤需要在寫入前採用符合欄位容量的規則。[名稱解析](../backend/auth.py#L38) · [歸屬欄位](../backend/migrations/versions/0002_add_attribution_columns.py#L29) · [歸屬規格](specs/auth.md#L44)

### Nits

- **單一服務的部分網址略過登入畫面。** 建置後直接開啟 `/docs`、`/redoc` 或 `/openapi.json`，實測均由 FastAPI 預設路由直接回應。它們優先於 SPA，未登入時不會出現登入頁，已登入時也不會依未知網址規則前往 Dashboard。[路由建立](../backend/main.py#L56) · [SPA 掛載](../backend/main.py#L95) · [前端路由規格](specs/auth.md#L19)
- **正式模式的測試登入端點未固定回傳 `404`。** FastAPI 會先驗證請求內容，再執行模式判斷。以空 JSON 物件呼叫時實測回傳 `422`，目前測試只檢查內容有效的情況。[端點](../backend/auth.py#L243) · [現有測試](../backend/tests/test_auth.py#L141) · [測試模式規格](specs/auth.md#L76)
- **刪除回應與四份領域規格的歸屬契約不一致。** 規格寫明所有端點的回應都包含 `created_by`、`updated_by`，實際刪除回應只含刪除結果、ID 及適用的關聯筆數。應釐清這兩個欄位適用的回應範圍。[Organization 規格](specs/organizations.md#L29) · [Contact 規格](specs/contacts.md#L31) · [Deal 規格](specs/deals.md#L44) · [Activity 規格](specs/activities.md#L41) · [刪除回應範例](../backend/crm/organizations.py#L362)
- **共用畫面規格遺漏瀏覽器直接連線 Supabase Auth 的需求。** 規格寫明前端只與後端 JSON API 溝通，實作依計畫直接透過 Supabase SDK 登入及續期。若按該規格限制瀏覽器只能連線本站，正式登入會失敗。[共用畫面規格](specs/shell-and-brand.md#L7) · [Supabase 用戶端](../frontend/src/features/auth/authClient.ts#L196) · [實作計畫](changes/multi-user/plan.md#L24)

## 資料庫、部署與測試規範（Standards）

### Important

1. **未版本化的資料庫可能缺欄位，卻被標記為已升至最新版。** `run_migrations` 只根據 `organizations.created_by` 判定四張表皆已完成 `0002`。以只有該欄位的舊結構實測，升級成功標記為 `0003_enable_rls`，隨後讀取 Organization 卻因缺少 `organizations.updated_by` 失敗。應在 stamp 前逐表核對兩個欄位，補齊差異或明確中止升級。[版本判定](../backend/db.py#L226) · [升級計畫](changes/multi-user/plan.md#L36)

2. **兩個後端同時首次啟動，可能重複載入範例資料。** 空庫檢查與寫入使用不同交易。讓兩個行程在同一個已完成 migration 的 PostgreSQL 空庫都讀到空表後繼續，兩者都回報已載入，最後得到 12 筆 organizations、36 筆 deals，規格是 6 筆與 18 筆。初始化需要在資料庫端協調檢查與寫入。[啟動入口](../backend/main.py#L51) · [範例資料載入](../backend/seed.py#L751) · [範例資料規格](specs/architecture.md#L45)

3. **使用計畫列出的 Supabase 共用 Transaction Pooler 時，重複查詢可能間歇失敗。** Postgres 引擎只設定 `pool_pre_ping`。本機依鎖定版本建立連線，確認 psycopg 的 `prepare_threshold` 為 `5`，重複查詢會自動建立具名 prepared statement。Supabase 的共用交易模式不支援這個功能，後續交易若分配到其他連線就可能找不到原先的 statement。採用此連線模式時應停用自動 prepare。[引擎建立](../backend/db.py#L195) · [連線池計畫](changes/multi-user/plan.md#L208) · [Supabase 連線池相容性說明](https://supabase.com/kb/troubleshooting/disabling-prepared-statements-qL8lEL)

4. **前端單元測試未達本機每項一秒的驗收門檻。** 完整 `npm test` 中有 16 項 Vitest 個別測試超過一秒，另以 verbose 模式重跑有 23 項。兩次的 Contact 詳細頁歸屬測試分別為 2.566 秒及 3.132 秒，App Shell 新增交易測試分別為 1.954 秒及 3.141 秒。兩次套件皆通過。[專案門檻](../AGENTS.md#L22) · [Contact 詳細頁測試](../frontend/src/features/contacts/ContactDetailPage.test.tsx#L90) · [App Shell 測試](../frontend/src/App.test.tsx#L81)

### Nits

- **並行 Playwright 執行會共用登入狀態檔。** 即使兩次執行已使用不同連接埠與資料庫，只要共用系統暫存目錄，後完成的 setup 就會覆寫固定的 `accountable-e2e-auth-state.json`。另一輪新建的瀏覽器 context 讀到不同 origin 的資料，原本已登入的案例會落到登入頁。預設檔名應隨每次測試執行分配，並讓 setup 與測試專案共用該路徑。[Playwright 設定](../playwright.config.ts#L11) · [setup 寫入點](../e2e/auth.setup.ts#L11) · [共用路徑](../e2e/helpers.ts#L5)

## 驗證範圍

在受審提交的暫存副本執行 `npm test`，8 項 hooks、33 項 pytest、58 項 Vitest 及 12 項 Playwright（含登入 setup）全數通過。`npm run build`、後端型別檢查與分支 8 筆提交的 gitleaks 掃描亦通過。

另以 Chrome 驗證延遲回應下的搜尋、編輯及登入切換，以隔離 SQLite 與 PostgreSQL 16.16 驗證升級、初始化、資料寫入及搜尋行為。全新 PostgreSQL 升至 `0003_enable_rls` 後，五張目標資料表均已啟用 RLS。Supabase SDK 與連線池行為依鎖定版本及官方文件核對，實際 Supabase 專案與 Render 部署未連線實測。

規格與計畫共 11 項 Important、4 項 Nits。資料庫、部署與測試規範共 4 項 Important、1 項 Nit。
