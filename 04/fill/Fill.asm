// This file is part of www.nand2tetris.org
// and the book "The Elements of Computing Systems"
// by Nisan and Schocken, MIT Press.
// File name: projects/04/Fill.asm

// Runs an infinite loop that listens to the keyboard input.
// When a key is pressed (any key), the program blackens the screen,
// i.e. writes "black" in every pixel;
// the screen should remain fully black as long as the key is pressed. 
// When no key is pressed, the program clears the screen, i.e. writes
// "white" in every pixel;
// the screen should remain fully clear as long as no key is pressed.

// Put your code here.
// (LOOP) 主迴圈：不斷讀取鍵盤狀態
(LOOP)
    @KBD
    D=M         // 讀取鍵盤記憶體位置 (RAM[24576]) 的值

    @BLACK
    D;JNE       // 如果 D != 0 (有按鍵被按下)，跳轉到 BLACK

    @color
    M=0         // 沒有按鍵被按下：將顏色設定為白色 (0)
    @DRAW
    0;JMP       // 跳轉到 DRAW 開始繪製

(BLACK)
    @color
    M=-1        // 有按鍵被按下：將顏色設定為黑色 (-1 / 0xFFFF)

(DRAW)
    @SCREEN
    D=A
    @i
    M=D         // 初始化指標 i = SCREEN (16384)

(DRAW_LOOP)
    // 檢查是否已畫完整個螢幕 (螢幕範圍：RAM[16384] ~ RAM[24575]，共 8192 個 words)
    @i
    D=M
    @KBD
    D=D-A       // D = i - 24576
    @LOOP
    D;JGE       // 如果 i >= 24576，代表畫完了，跳回主迴圈 (LOOP)

    // 將顏色寫入當前的螢幕像素區塊
    @color
    D=M
    @i
    A=M
    M=D         // RAM[i] = color

    // 指標移至下一個 word
    @i
    M=M+1

    @DRAW_LOOP
    0;JMP       // 繼續畫下一個 word