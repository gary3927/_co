# 第 13 週作業：Nand2Tetris 作業系統（Jack OS）設計與運作原理深度解析

本筆記旨在深入探討 Nand2Tetris 第 12 章（Jack OS）的系統設計架構、記憶體管理演算法與硬體互動機制。由於 Hack 電腦的硬體架構極為精簡——ALU 僅支援整數加法與位元邏輯運算、缺乏硬體乘法器與除法器、沒有記憶體保護機制，也無獨立的 I/O 控制指令——因此 Jack OS 同時扮演了**標準函式庫（Standard Library）**與**硬體抽象層（HAL）**的角色。它透過純軟體演算法彌補硬體運算能力的不足，並利用記憶體映射（Memory-Mapped I/O）封裝底層硬體操作，讓高階應用程式得以順利執行。

---

## 一、 系統整體設計哲學

Jack OS 的設計與現代主流作業系統（如 Linux 或 Windows）有顯著差異，其核心特徵可歸納為以下三點：

1. **單工與無檔案系統（Single-tasking & No File System）**
   Hack 平台一次僅執行單一應用程式，不需要行程排程器（Process Scheduler）或多執行緒切換；同時系統沒有連接磁碟機，因此不包含檔案系統與目錄管理。
2. **無特權隔離（Unprivileged Execution）**
   Hack CPU 沒有「核心態（Kernel Mode）」與「使用者態（User Mode）」的硬體權限區分。在編譯階段，OS 的 8 個 `.jack` 類別會被編譯為 `.vm` 虛擬機碼，直接與應用程式的 `.vm` 檔放在同一個資料夾下進行連結與執行。呼叫 OS API 在底層與呼叫一般函式完全相同。
3. **純軟體演算法補償（Software-Emulated Capabilities）**
   所有高階語言常見的基礎設施（如動態配置記憶體 `new`、乘除法、字串處理、2D 繪圖與文字終端機），全部由 Jack 語言編寫的演算法從零建構而成。

### 系統層級互動架構
* **高階應用程式**（例如：俄羅斯方塊 `Main.jack`）
  * ⬇ *呼叫標準 API（如 `Memory.alloc`、`Screen.drawLine`、`Keyboard.readLine`）*
* **Jack 作業系統**（`Math`、`String`、`Array`、`Memory`、`Screen`、`Output`、`Keyboard`、`Sys`）
  * ⬇ *透過指標魔法與記憶體映射（Memory-Mapped I/O）直接讀寫實體位址*
* **Hack 硬體平台**（16-bit CPU、32K RAM、512×256 黑白螢幕、標準鍵盤）

---

## 二、 RAM 記憶體配置與運作基礎（Memory Map）

Hack 電腦的硬體不會自動區分資料類型，因此作業系統與硬體事先約定了整塊 32K RAM 的位址劃分規則。各 OS 模組只需針對約定的記憶體區段進行讀寫，即可完成資源調度與外部裝置控制，確保系統穩定運作而不互相覆蓋：

| RAM 位址範圍 | 容量大小 | 區段名稱 | 運作原理與用途說明 | 負責管理的模組 |
| :--- | :--- | :--- | :--- | :--- |
| `0` – `15` | 16 Words | 虛擬暫存器 | 存放 VM 執行環境的核心指標（如 `SP`, `LCL`, `ARG`, `THIS`, `THAT`），維持函式呼叫與堆疊狀態。 | VM 轉譯器 / 編譯器 |
| `16` – `255` | 240 Words | 靜態變數區 | 存放所有類別的 `static` 全域變數（例如 `Memory.jack` 追蹤可用空間的 `freeList` 指標）。 | 編譯器 |
| `256` – `2047` | 1,792 Words | 執行期堆疊區（Stack） | 每次呼叫函式時動態推入參數、返回位址與區域變數，函式返回時自動彈出釋放。 | VM 轉譯器 |
| `2048` – `16383` | 14,336 Words | **堆積區（Heap）** | 程式執行 `Array.new` 或建立物件時動態切割配置的倉庫，用完後透過鏈結串列演算法回收。 | **`Memory.jack`** |
| `16384` – `24575` | 8,192 Words | **螢幕記憶體映射區** | 螢幕硬體電路會即時掃描此區段，OS 只要修改對應位址的 bit 值，畫面像素就會同步改變。 | **`Screen.jack` / `Output.jack`** |
| `24576` | 1 Word | **鍵盤記憶體映射區** | 當使用者按下按鍵時，硬體會自動將該按鍵的 ASCII 碼寫入此位址（未按鍵時為 `0`）。 | **`Keyboard.jack`** |

---

## 三、 八大核心模組與底層演算法詳解

### 1. 記憶體直接存取與動態管理（`Memory.jack` & `Array.jack`）

#### (1) 突破語言限制的 `peek` 與 `poke` 機制
Jack 是強型別語言，語法上不支援指標（Pointer）運算，照理說無法直接讀寫指定的實體 RAM 位址。`Memory.jack` 利用了 Jack 編譯器處理陣列的底層特性——存取 `arr[i]` 時，VM 實際計算的是記憶體位址 `*(arr + i)`。

因此在 `Memory.init()` 中，系統宣告一個靜態陣列 `static Array memory;`，並強行將其基底位址設為 `0`：
```jack
// Memory.jack 核心概念
static Array memory;

function void init() {
    let memory = 0; // 將陣列起始位址指向實體 RAM 的第 0 格
    // ... 初始化 freeList ...
    return;
}

function int peek(int address) {
    return memory[address]; // 等同於直接讀取 RAM[address]
}

function void poke(int address, int value) {
    let memory[address] = value; // 等同於直接寫入 RAM[address] = value
    return;
}
```
透過這兩個函式，整個作業系統獲得了直接操控任意硬體記憶體位址的能力。

#### (2) Heap 動態記憶體配置演算法（Free List）
* **資料結構設計**：`Memory.jack` 將 `2048` 到 `16383` 共 14,336 個 Words 視為一個大型可用區塊，並維護一條單向鏈結串列（`freeList`）來追蹤所有空閒區塊。每個空閒區塊的前 2 個 Word 為標頭（Header）：
  * `block[0]`（`next`）：指向下一個空閒區塊的起始位址（若為最後一塊則為 `null` / `0`）。
  * `block[1]`（`size`）：記錄此空閒區塊包含標頭在內的總長度。
* **`Memory.alloc(int size)`（空間配置）**：
  1. 走訪 `freeList`，採用 **First-Fit（首次適配）演算法**尋找第一個滿足 `blockSize >= size + 2` 的區塊（多出的 2 個 Word 用來存放新區塊的標頭）。
  2. 為了避免頻繁修改鏈結串列的前後指標，實作上通常從找到的空閒區塊**尾端**切出 `size + 2` 的空間，並將原區塊的 `size` 減去 `size + 2`。
  3. 在新切出區塊的標頭記錄其大小，並回傳 `區塊起始位址 + 2` 給應用程式（隱藏標頭細節，讓應用程式直接從資料區開始使用）。
* **`Memory.deAlloc(Array o)`（空間回收）**：
  1. 收到應用程式傳回的物件指標 `o` 後，將位址往前退 2 格（`o - 2`）找回該區塊的標頭。
  2. 將此區塊重新接回 `freeList` 串列中，使釋放的空間能被後續的 `alloc` 重複利用。
* **`Array.jack`**：本身不維護任何資料結構，其 `Array.new(size)` 與 `dispose()` 皆是直接封裝呼叫 `Memory.alloc(size)` 與 `Memory.deAlloc(this)`。

---

### 2. 純軟體模擬數學運算（`Math.jack`）

Hack CPU 的 ALU 沒有硬體乘法器與除法器，若用「連續加法」計算 $30000 \times 2$，迴圈需執行 3 萬次，效能無法接受。`Math.jack` 透過位元演算法將運算複雜度降至 $O(n)$（$n = 16$ 位元）：

* **二進位位移乘法（`Math.multiply`）**：
  * `Math.init()` 預先建立一個長度為 16 的陣列 `twoToThe`，依序存入 $2^0, 2^1, \dots, 2^{15}$ 的位元遮罩。
  * 計算 $x \times y$ 時，模仿人類直式乘法的二進位版本：跑一個固定 16 次的迴圈（`j = 0..15`），透過位元 `AND` 運算檢查 `y` 的第 `j` 個 bit 是否為 1。若為 1，則將目前的 `shiftedX` 累加至總和 `sum`；每次迭代結束時執行 `let shiftedX = shiftedX + shiftedX;`（等同於算術左移 1 位）。無論數字多大，最多只需 16 次加法即可完成。
* **二進位遞迴除法（`Math.divide`）**：
  * 先記錄正負號並將兩數轉為絕對值，接著透過遞迴不斷將除數 `y` 乘以 2（`2 * y`），直到大於被除數 `x` 為止，再由深層遞迴逐層退回減去對應倍數並累加商數，同樣只需最多 16 步即可求出整數商。
* **二分搜尋開根號（`Math.sqrt`）**：
  * 因為 16 位元有號整數的最大值為 $2^{15} - 1 = 32767$，其平方根必介於 $0$ 到 $181$（即 $2^8 - 1$）之間。演算法從高位元到低位元（`j = 7` 遞減至 `0`）逐一測試加上 $2^j$ 後的平方是否小於等於 `x`（同時檢查溢位條件 `(y + 2^j)^2 > 0`），僅需固定 8 次迴圈即可精確求出整數平方根。

---

### 3. 字串與型別轉換（`String.jack`）

Jack 語言的字串並非基本資料型別，而是由 `String` 類別管理的物件：
* **內部結構**：包含三個欄位——儲存字元 ASCII 碼的動態陣列 `buffer`、建立時指定的最大容量 `maxLength`，以及目前實際字元數 `length`。
* **整數與字串互轉演算法**：
  * **`intValue()`（字串轉整數）**：從索引 `0` 開始走訪字元陣列，檢查負號 `'-'`（ASCII 45）後，逐位將字元減去 `'0'`（ASCII 48）轉為數值，並透過 `val = val * 10 + d` 累加還原為整數。
  * **`setInt(int val)`（整數轉字串）**：利用遞迴處理位數順序問題。每次計算 `lastDigit = val % 10`，先遞迴呼叫處理 `val / 10`（將高位的數字先寫入字串），待遞迴返回後再將 `lastDigit + 48` 附加至字串尾端。

---

### 4. 圖形繪製與文字終端機（`Screen.jack` & `Output.jack`）

#### (1) `Screen.jack`（點陣圖形引擎）
* **像素與記憶體映射公式**：
  Hack 螢幕解析度為寬 $512 \times$ 高 $256$ 像素，每個 bit 對應 1 個黑白像素（`1` 為黑、`0` 為白）。每一橫列 512 個像素需要 $512 / 16 = 32$ 個 16-bit Words 來儲存。
  因此，要在座標 $(x, y)$ 畫點時，`drawPixel(x, y)` 會先計算出目標 Word 的實體 RAM 位址：
  $$\text{address} = 16384 + (y \times 32) + (x / 16)$$
  接著計算該像素在這個 16-bit Word 內的第幾個 bit（`bit = x % 16`），透過 `Memory.peek(address)` 讀出原數值，利用 `twoToThe[bit]` 進行位元 `OR`（畫黑點）或位元 `AND` 補數（畫白點）運算後，再用 `Memory.poke` 寫回 RAM。
* **無浮點數幾何繪圖演算法**：
  * **直線（`drawLine`）**：由於系統不支援浮點數，無法直接計算斜率 $m = dy / dx$。系統採用純整數加減法的 **Bresenham 演算法**，透過維護一個累積誤差變數 `diff`（`a * dy - b * dx`），在每一步決定要往水平方向或垂直方向前進一格。
  * **圓形（`drawCircle`）**：利用畢氏定理，從圓心垂直偏移量 `dy = -r` 到 `+r` 逐行掃描，計算每一橫列的半弦長 $\sqrt{r^2 - dy^2}$，並呼叫高效的水平線繪製函式將實心圓填滿。

#### (2) `Output.jack`（文字終端機抽象層）
* `Output` 建立在 `Screen` 之上，將 $512 \times 256$ 的螢幕劃分為 **23 行（Rows）$\times$ 64 列（Columns）** 的文字網格。
* 系統在 `Output.init()` 時載入一張內建的點陣字型表（Bitmap Font Map），每個 ASCII 字元都對應一個 $11 \times 8$ 像素的點陣圖。
* 當呼叫 `Output.printChar(c)` 時，系統根據目前的游標座標（`cursorRow`, `cursorCol`），將該字元的 11 列點陣資料逐一寫入對應的螢幕記憶體位址，並自動將游標右移或換行。

---

### 5. 鍵盤輪詢與系統生命週期（`Keyboard.jack` & `Sys.jack`）

* **`Keyboard.jack`（忙等輪詢輸入）**：
  * `keyPressed()` 直接回傳 `Memory.peek(24576)` 的值。
  * `readChar()` 實作了一個完整的按鍵狀態機：首先在游標位置顯示黑色方塊，接著進入第一個 `while` 迴圈持續輪詢（Polling）位址 `24576` 直到偵測到非零按鍵碼；記錄該按鍵後，進入第二個 `while` 迴圈等待使用者**放開按鍵**（避免按一次鍵被重複讀取數十次）；最後清除游標並呼叫 `Output.printChar()` 將字元印出。
  * `readLine()` 則在此基礎上處理 `Backspace`（ASCII 129，刪除字串最後一字元並呼叫 `Output.backSpace()`）與 `NewLine`（ASCII 128，結束輸入）。
* **`Sys.jack`（系統控制與延遲）**：
  * `Sys.wait(int duration)`：Hack 硬體沒有計時器中斷（Timer Interrupt），因此延遲功能是透過雙層空迴圈執行無意義的加法運算來消耗 CPU 時脈週期達成。
  * `Sys.halt()`：執行 `while (true) {}` 無窮迴圈，安全凍結 CPU 狀態。
  * `Sys.error(int errorCode)`：當發生除以零、陣列長度為負或記憶體耗盡等例外狀況時，呼叫 `Output.printString("ERR")` 印出錯誤代碼並呼叫 `Sys.halt()` 終止系統。

---

## 四、 系統啟動與執行流程（Bootstrapping）

當 Hack 電腦通電或按下 Reset 鍵後，軟硬體交接的完整生命週期如下：

1. **硬體啟動（Bootstrap Code）**：CPU 的 Program Counter（PC）歸零，從 ROM 位址 `0` 開始執行組合語言啟動碼，將堆疊指標 `SP` 設定為 `256`，並透過 VM `call` 指令跳轉至 `Sys.init()`。
2. **OS 模組依序初始化**：`Sys.init()` 必須嚴格按照依賴順序喚醒各模組的 `init()` 函式（因為 `Math`、`Output` 等模組初始化時會使用 `Array.new`，所以 `Memory.init()` 必須第一個執行）：
   * 第一步：`Memory.init()` $\rightarrow$ 建立 Heap 的初始 `freeList` 區塊（位址 `2048`，長度 `14336`）。
   * 第二步：`Math.init()` $\rightarrow$ 計算並儲存 $2^0$ 至 $2^{15}$ 的位元遮罩陣列。
   * 第三步：`Screen.init()` $\rightarrow$ 清空螢幕並將預設畫筆顏色設為黑色（`true`）。
   * 第四步：`Output.init()` $\rightarrow$ 初始化點陣字型表，將文字游標歸零至 `(0, 0)`。
   * 第五步：`Keyboard.init()` $\rightarrow$ 初始化鍵盤介面。
3. **交棒給應用程式**：所有 OS 基礎服務就緒後，`Sys.init()` 呼叫使用者的 `Main.main()`，正式執行高階應用程式。
4. **程式結束與系統凍結**：當 `Main.main()` 執行完畢返回時，`Sys.init()` 會緊接著呼叫 `Sys.halt()` 進入無窮迴圈，防止 CPU 繼續往下讀取未定義的 ROM 指令。

---

## 五、 學習心得與總結

透過深入閱讀 Nand2Tetris 第 12 章的作業系統原始碼，我們得以窺見現代作業系統與標準函式庫最本質的樣貌。在沒有硬體乘除法、沒有指標型別、也沒有專用繪圖晶片的極簡條件下，Jack OS 巧妙地運用「陣列基底歸零（`let memory = 0`）」、「鏈結串列 Heap 管理」、「二進位位移運算」以及「記憶體映射 I/O」，將硬體的物理限制轉化為高階程式設計師手中直覺易用的 API。這份實作完美串接了從底層邏輯閘、CPU 架構、組譯器、VM 轉譯器到高階編譯器的完整計算機系統拼圖。