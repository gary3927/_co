# Nand2Tetris Project 08: Virtual Machine II (Program Control)

本專案為 Nand2Tetris 第 8 章作業實作的完整版 **VM Translator（虛擬機翻譯器）**，使用 Python 編寫。程式能將高階虛擬機位元組碼（`.vm`）完整翻譯為 Hack 平台組合語言（`.asm`），支援算術邏輯運算、記憶體區段存取、程式流程控制以及完整的函式呼叫機制。

## 專案結構

```text
08/
├── VMTranslator.py          # VM 翻譯器主程式（支援單一檔案與資料夾批次編譯）
├── README.md                # 本說明文件
├── ProgramFlow/             # 程式流程控制測試
│   ├── BasicLoop/
│   └── FibonacciSeries/
└── FunctionCalls/           # 函式呼叫與遞迴測試
    ├── SimpleFunction/
    ├── NestedCall/
    ├── FibonacciElement/
    └── StaticsTest/
```

## 核心功能與實作說明

1. **算術與邏輯運算（Stack Arithmetic）**
   * 支援雙元運算（`add`, `sub`, `and`, `or`）、一元運算（`neg`, `not`）及條件比較運算（`eq`, `gt`, `lt`）。
   * 透過全域計數器（`label_counter`）動態產生唯一跳轉標籤，避免多次比較運算時發生命名衝突。
2. **記憶體區段存取（Memory Access）**
   * 支援全部 8 個虛擬記憶體區段：`constant`、`local`、`argument`、`this`、`that`、`temp`、`pointer` 與 `static`。
   * `static` 變數以 `<檔名>.<索引>` 命名，確保多檔案合併編譯時各檔案的靜態變數彼此獨立、互不覆蓋。
3. **程式流程控制（Program Flow）**
   * 實作 `label`、`goto` 與 `if-goto`。
   * 標籤名稱自動加上當前函式前綴（`<函式名>$<標籤名>`），確保不同函式內的同名標籤具備獨立作用域。
4. **函式呼叫與堆疊幀管理（Function Calling）**
   * **`function f k`**：宣告函式進入點 `(f)` 並初始化 `k` 個區域變數為 `0`。
   * **`call f n`**：依序將返回位址（`f$ret.<計數>`）與呼叫者的 `LCL`、`ARG`、`THIS`、`THAT` 狀態壓入堆疊，重新計算並設定被呼叫函式的 `ARG` 與 `LCL`，最後跳轉執行。
   * **`return`**：利用暫存器 `R13`（`endFrame`）與 `R14`（`retAddr`）保存框架狀態，將回傳值寫入呼叫者堆疊頂端，並完整還原呼叫者的記憶體指標後跳回返回位址。
5. **啟動引導碼與多檔案編譯（Bootstrap & Directory Handling）**
   * 當輸入參數為資料夾路徑時，翻譯器會自動在輸出的 `.asm` 檔頭寫入啟動碼（將 `SP` 初始化為 `256` 並執行 `call Sys.init 0`），接著將資料夾內所有 `.vm` 檔案依序翻譯並合併輸出為同名的 `.asm` 檔案。

## 執行方式

### 1. 翻譯單一 `.vm` 檔案（不加入啟動碼）
適用於沒有 `Sys.init` 的基礎測試：
```bash
python 08/VMTranslator.py 08/ProgramFlow/BasicLoop/BasicLoop.vm
```

### 2. 翻譯整個資料夾（自動加入啟動碼並合併所有 `.vm`）
適用於包含多檔案與 `Sys.init` 的完整程式：
```bash
python 08/VMTranslator.py 08/FunctionCalls/FibonacciElement
```

## 測試驗證結果

所有產生的 `.asm` 檔案皆已透過官方 **CPU Emulator (2.5)** 載入對
應的 `.tst` 測試腳本執行驗證，結果全數通過（`End of script - Comparison ended successfully`）：

* **ProgramFlow**
  * `BasicLoop.tst`：通過
  * `FibonacciSeries.tst`：通過
* **FunctionCalls**
  * `SimpleFunction.tst`：通過
  * `NestedCall.tst`：通過
  * `FibonacciElement.tst`：通過
  * `StaticsTest.tst`：通過