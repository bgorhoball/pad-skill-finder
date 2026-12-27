# PAD 替代搜尋（PWA）

- **找技能**：選擇主動或隊長技能效果，設定最少數值、回合、Loop、顏色和對象，找出同時具備的寵物。
- **找武器**：按覺醒數量找武器，並標出能觸發輔助共鳴的。
- **隊伍**：記錄別人的隊伍（可以由 PDC 圖片的 QR code 或「No」編號自動輸入，圖片不會上傳），試換成自己有的寵物，比較技能加速、耐性和技能的差別。
- **覺醒**：用繁體中文解說每個覺醒，並標示最近新增和調整的。
- **找替代**：輸入缺少的寵物編號，找出技能或覺醒相似的隊員或武器。

網址：<https://bgorhoball.github.io/pad-skill-finder/>

只供個人使用，與 GungHo 無關。

```sh
npm start        # http://localhost:8080
npm test
npm run coverage -- <PADDashFormation>/monsters-info   # 找出解析器未認得的技能用字
```

純靜態檔案，不需要建置。GitHub Pages 直接發佈 `main` 分支。

## 資料來源

- 執行時直接讀取 [PADDashFormation](https://github.com/Mapaler/PADDashFormation) 的 `ckey.json`、`mon_ja.json`、`skill_ja.json`。這些是維護者從日版遊戲擷取的資料，由維護者人手更新。
- 每次開啟先比對 `ckey.json`，有新版才下載，並存入 IndexedDB 供離線使用。
- 只公布、未在遊戲推出的寵物不會有資料。
- 寵物資料版權屬 GungHo Online Entertainment。repo 不存放寵物資料和遊戲圖片；隊伍頭像在需要時由 PADDashFormation 下載，只存在使用者的裝置。

## 結構

| 檔案 | 用途 |
|---|---|
| `core/data.js` | 下載、精簡、快取資料 |
| `core/skills.js` | 把日文技能說明拆成效果、數值、回合、目標 |
| `core/awakenings.js` | 覺醒名稱和大小覺醒折算 |
| `core/match.js` | 比對和排名 |
| `core/leader.js` | 隊長技能分類 |
| `core/team.js` | 隊伍統計和比較 |
| `core/pdc.js` | 讀 PDC 圖片的 QR code；解碼用 [zxing-wasm](https://github.com/Sec-ant/zxing-wasm)（MIT，內含 Apache-2.0 的 zxing-cpp，`vendor/zxing/`） |
| `core/ocr.js` | 從圖片讀出編號；字形範本 `core/glyphs.js` 由 `tools/make-glyphs.py` 產生 |
| `core/guide.js` | 覺醒的繁中說明 |
| `icon.js` | 自製覺醒圖示；連按兩下右上角的按鈕可改用遊戲圖示和隊伍頭像（由 PADDashFormation 載入，不存放在這裡） |
| `core/search.js` | 按技能條件搜尋 |
| `app.js`、`ui.js`、`views/` | 介面 |
