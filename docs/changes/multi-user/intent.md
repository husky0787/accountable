# 變更意圖：登入驗證、全域搜尋與使用者選單

## 問題

Accountable 目前只能在單一電腦上供單人使用。團隊無法共享資料、沒有人需要登入，也缺少快速找到特定紀錄的方式。

## 預期成果

小型團隊可以在網頁上共用同一個 Accountable。每個人都需要登入，並協作處理相同的 organizations、contacts 與 deals：每筆紀錄的詳細頁會顯示新增者與最後修改者，活動時間軸則顯示每筆活動的新增者。頂部列的搜尋框會展開依 Organizations、Contacts 與 Deals 分組的即時下拉清單，點選即可直達對應紀錄。點擊使用者姓名縮寫開啟的選單中，提供主題切換（Light、Dark 或 System，預設為 System）與登出功能。

## 限制條件

- 資料改存於 Supabase 上的 Postgres，仍透過 SQLAlchemy Core 存取；測試則維持使用各自獨立的 SQLite 資料庫。
- 登入採用 Supabase Auth 的 Email 與密碼驗證。瀏覽器端僅持有 publishable key；後端必須在每一次請求驗證 token，並一律從驗證後的 token 取得使用者身分，絕不採信請求內容帶入的使用者欄位。
- 不提供註冊（sign-up）頁面；成員帳號統一在 Supabase 後台儀表板新增。
- 環境設定存放於 `.env`，包含 `DATABASE_URL`、`SUPABASE_URL` 與 `SUPABASE_PUBLISHABLE_KEY`。
- 每筆 organization、contact、deal 與 activity 皆紀錄「新增者」與「最後修改者」。詳細頁同時顯示新增者與最後修改者；活動時間軸顯示每筆活動的新增者；列表表格與 Pipeline 卡片維持精簡，不增加歸屬欄位。人員優先以顯示名稱呈現，若無設定名稱則顯示 Email，頂部選單的使用者縮寫亦依相同來源產生。預先載入的範例紀錄與活動一律標示為 `Sample data`。
- 端對端測試與 `ui-check` 必須在不需任何真實密碼且絕不連線至 Supabase 的情況下完成登入；CI 不需要任何機密設定（secrets）。
- 頂部搜尋列僅比對紀錄名稱、不分大小寫，且在 SQLite 與 Postgres 上的行為一致。輸入時展開依 Organizations、Contacts 與 Deals 分組的即時下拉清單，選取結果即前往該紀錄詳細頁。各列表頁既有的篩選搜尋框維持原狀。
- 主題切換從原本的深色模式按鈕移入使用者選單中；未儲存偏好時預設為 `System`，並跟隨裝置的外觀設定。
- Accountable 正式執行時現在需要網路連線以存取 Supabase；所有測試仍可在離線狀態下執行。
- 應用程式以單一 Web Service 部署到 Render 免費方案：由 FastAPI 同時提供建置好的前端靜態檔與 API、啟動時自動執行資料庫 migrations，並透過其 `onrender.com` 網址提供服務。以 `render.yaml` 描述部署設定，Supabase 相關設定於 Render 後台填入，不得寫入檔案中。
- 每個單元測試（包含既有與新增）在這台電腦上都必須在一秒內執行完畢，因為 CI 執行機器速度慢得多。
- 除非 `plan.md` 提出充分理由，否則不引入新的相依套件。

## 不在本次變更範圍內

- 角色與權限控管：所有已登入使用者都能執行全部操作。
- 將本機 SQLite 檔案中的既有資料搬移到 Supabase；Supabase 端直接從範例資料開始。
- Google 第三方登入、Magic Links 或重設密碼功能。

## 成功標準

1. 無論 `.env` 中是否填有 Supabase 設定，`npm run check` 皆可通過，且絕不會連線至 Supabase。
2. 未登入時，所有頁面皆顯示登入畫面，且所有 API 路由皆拒絕存取；登入後，所有既有功能皆正常運作。
3. 每筆紀錄的詳細頁皆顯示新增者與最後修改者，每筆活動時間軸項目皆顯示新增者，預先載入的範例資料標示為 `Sample data`。
4. 頂部搜尋列會開啟依類型分組的即時下拉清單，能以名稱片段（不分大小寫）找到對應的 organization、contact 與 deal 並跳轉至其詳細頁，同時各列表頁既有的搜尋框依然正常運作。
5. 未儲存主題偏好時預設為 `System`，使用者選單中的主題選擇會被記住，且 `System` 會跟隨裝置的外觀設定。
6. 建置後的應用程式可在本機以與 Render 相同的方式啟動，並能連線至 Supabase 完成登入與操作。
