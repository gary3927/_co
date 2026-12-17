# 第 11 章（Project 11：Jack Compiler）

## 本次完成內容
- 新增 `JackCompiler.js`（Node.js），可將 Jack 原始碼編譯成 VM code（`.vm`）。
- 已對 `11/` 內各專案資料夾的 `.jack` 產生對應 `.vm` 檔。

## 編譯器實作重點
- 先做詞彙切分（tokenize）並移除註解（`//`、`/* ... */`）。
- 建立 Symbol Table（class scope：static/field；subroutine scope：arg/var），並處理 method 的隱含 `this` 參數。
- 依 Jack 語法結構產生 VM 指令：
  - `class / subroutine / var / statements / expression / term` 等遞迴編譯
  - `let` 支援陣列元素存取（`that` segment）
  - `if / while` 使用自動產生的 label
  - constructor 會配置 field 記憶體並設定 `pointer 0`
  - method 會將 `argument 0` 設為 `pointer 0`
  - 物件方法呼叫會自動傳入物件參照作為第 0 個參數
  - 字串常數以 `String.new` / `String.appendChar` 建立

## 產生的 VM 檔案
- `Average/Main.vm`
- `ComplexArrays/Main.vm`
- `ConvertToBin/Main.vm`
- `Pong/Ball.vm`
- `Pong/Bat.vm`
- `Pong/Main.vm`
- `Pong/PongGame.vm`
- `Seven/Main.vm`
- `Square/Main.vm`
- `Square/Square.vm`
- `Square/SquareGame.vm`

## 使用方式
在 `11/` 目錄下執行（可針對單一檔或整個資料夾）：

```powershell
node .\JackCompiler.js .\Seven
node .\JackCompiler.js .\ConvertToBin
node .\JackCompiler.js .\Square
node .\JackCompiler.js .\Average
node .\JackCompiler.js .\Pong
node .\JackCompiler.js .\ComplexArrays
```

## 驗證情況
- 已實際執行 `JackCompiler.js`，確認上述各資料夾的 `.jack` 皆可成功編譯並輸出 `.vm`。
- 未執行 nand2tetris 官方 VM Emulator / Jack OS 的 GUI 執行測試（本環境未提供對應工具）。
