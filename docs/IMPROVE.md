# 持續改進開發護欄（Improve the harness）

在部署階段（Deploy），完成審查修正之後、合併之前執行本流程：

1. 檢視這次變更中出了哪些問題：審查發現的項目、使用者修正的地方、自動化檢查抓到的問題，以及真實瀏覽器、外部服務／部署實測與子代理／hooks 協作過程中浮現的缺口。
2. 只要同一個錯誤發生過兩次，就將修正規則加入 `AGENTS.md` 或 `docs/REVIEW.md`，或向使用者建議修改 `docs/STANDARDS.md`。如果工具可以可靠地自動攔截，則改為加入自動化檢查中（並確認護欄本身的測試也納入檢查流程）。
3. 清理 `AGENTS.md`、`docs/STATUS.md`、`docs/TECH_STACK.md`、`docs/REVIEW.md`、子代理定義（`.agents/agents/`）、技能檔（`.agents/skills/`）、檢查腳本、hooks 與 CI 中已過時的內容，並確認未與 `main` 上的護欄／CI 調整產生落差。
4. 若有修改任何程式碼或檢查腳本，請重新執行 `npm run check`（若只修改文件，執行 `npm run check:quick`），除非使用者要求，否則將 git commit 留給使用者處理。
5. 改進本文件本身，讓下一輪變更做得更好。請將這一步留到最後執行。
