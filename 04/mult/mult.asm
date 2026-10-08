// This file is part of www.nand2tetris.org
// and the book "The Elements of Computing Systems"
// by Nisan and Schocken, MIT Press.
// File name: projects/04/Mult.asm

// Multiplies R0 and R1 and stores the result in R2.
// (R0, R1, R2 refer to RAM[0], RAM[1], and RAM[2], respectively.)

// Put your code here.
// This file is part of www.nand2tetris.org
// and the book "The Elements of Computing Systems"
// by Nisan and Schocken, MIT Press.
// File name: projects/04/mult/Mult.asm

// Multiplies R0 and R1 and stores the result in R2.
// (R0, R1, R2 refer to RAM[0], RAM[1], and RAM[2], respectively.)

// 初始化 R2 = 0
@R2
M=0

// 讀取 R1 作為計數器 count
@R1
D=M
@count
M=D

(LOOP)
    // 檢查 count 是否小於等於 0，若是則結束
    @count
    D=M
    @END
    D;JLE

    // R2 = R2 + R0
    @R0
    D=M
    @R2
    M=D+M

    // count = count - 1
    @count
    M=M-1

    // 無條件跳轉回 LOOP
    @LOOP
    0;JMP

(END)
    // 無窮迴圈，防止 PC 繼續執行未定義指令
    @END
    0;JMP